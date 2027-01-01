from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models as m
from . import schemas as s
from .db import Base, engine, get_db

CAPACITY = {"round": 10, "long": 16, "sweetheart": 2}

app = FastAPI(title="Wedding Table Planner API")
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+",
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup() -> None:
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        if db.get(m.Room, 1) is None:
            db.add(m.Room(id=1, name="Reception", width=6500, height=1500))
            db.commit()


def _get(db: Session, model, id_: int):
    obj = db.get(model, id_)
    if obj is None:
        raise HTTPException(404, f"{model.__name__} {id_} not found")
    return obj


def _apply(obj, data: dict):
    for k, v in data.items():
        setattr(obj, k, v)


# ---------- Whole plan ----------
@app.get("/api/plan", response_model=s.PlanOut)
def get_plan(db: Session = Depends(get_db)):
    return s.PlanOut(
        room=db.get(m.Room, 1),
        families=db.scalars(select(m.Family).order_by(m.Family.name)).all(),
        guests=db.scalars(select(m.Guest).order_by(m.Guest.last_name, m.Guest.first_name)).all(),
        tables=db.scalars(select(m.Table).order_by(m.Table.id)).all(),
        elements=db.scalars(select(m.RoomElement).order_by(m.RoomElement.id)).all(),
    )


@app.put("/api/layout")
def save_layout(body: s.LayoutUpdate, db: Session = Depends(get_db)):
    for p in body.tables:
        t = db.get(m.Table, p.id)
        if t:
            t.x, t.y = p.x, p.y
            if p.rotation is not None:
                t.rotation = p.rotation
    for p in body.elements:
        e = db.get(m.RoomElement, p.id)
        if e:
            e.x, e.y = p.x, p.y
            if p.rotation is not None:
                e.rotation = p.rotation
    db.commit()
    return {"ok": True}


@app.patch("/api/room", response_model=s.RoomOut)
def update_room(body: s.RoomUpdate, db: Session = Depends(get_db)):
    room = _get(db, m.Room, 1)
    _apply(room, body.model_dump(exclude_unset=True))
    db.commit()
    return room


# ---------- Families ----------
@app.post("/api/families", response_model=s.FamilyOut, status_code=201)
def create_family(body: s.FamilyIn, db: Session = Depends(get_db)):
    fam = m.Family(**body.model_dump())
    db.add(fam)
    db.commit()
    return fam


@app.patch("/api/families/{id}", response_model=s.FamilyOut)
def update_family(id: int, body: s.FamilyUpdate, db: Session = Depends(get_db)):
    fam = _get(db, m.Family, id)
    _apply(fam, body.model_dump(exclude_unset=True))
    db.commit()
    return fam


@app.delete("/api/families/{id}", status_code=204)
def delete_family(id: int, db: Session = Depends(get_db)):
    fam = _get(db, m.Family, id)
    for g in fam.guests:
        g.family_id = None
    db.delete(fam)
    db.commit()


# ---------- Guests ----------
@app.post("/api/guests", response_model=s.GuestOut, status_code=201)
def create_guest(body: s.GuestIn, db: Session = Depends(get_db)):
    g = m.Guest(**body.model_dump())
    db.add(g)
    db.commit()
    return g


@app.post("/api/guests/bulk", response_model=list[s.GuestOut], status_code=201)
def create_guests_bulk(body: list[s.GuestIn], db: Session = Depends(get_db)):
    guests = [m.Guest(**b.model_dump()) for b in body]
    db.add_all(guests)
    db.commit()
    return guests


@app.patch("/api/guests/{id}", response_model=s.GuestOut)
def update_guest(id: int, body: s.GuestUpdate, db: Session = Depends(get_db)):
    g = _get(db, m.Guest, id)
    _apply(g, body.model_dump(exclude_unset=True))
    db.commit()
    return g


@app.put("/api/guests/{id}/seat", response_model=list[s.GuestOut])
def assign_seat(id: int, body: s.SeatAssign, db: Session = Depends(get_db)):
    """Seat a guest. If the seat is taken, the occupant is swapped into the guest's old seat."""
    g = _get(db, m.Guest, id)
    changed = [g]
    if body.table_id is None:
        g.table_id, g.seat = None, None
    else:
        table = _get(db, m.Table, body.table_id)
        if body.seat is None or not (0 <= body.seat < table.capacity):
            raise HTTPException(400, "Seat out of range")
        occupant = db.scalar(
            select(m.Guest).where(m.Guest.table_id == table.id, m.Guest.seat == body.seat, m.Guest.id != g.id)
        )
        old_table, old_seat = g.table_id, g.seat
        if occupant:
            occupant.table_id, occupant.seat = old_table, old_seat
            changed.append(occupant)
        g.table_id, g.seat = table.id, body.seat
    db.commit()
    return changed


@app.put("/api/tables/{id}/seat-family", response_model=s.SeatFamilyOut)
def seat_family(id: int, body: s.SeatFamily, db: Session = Depends(get_db)):
    """Seat every guest in a family at this table, filling free seats. Members already here stay put."""
    table = _get(db, m.Table, id)
    members = db.scalars(select(m.Guest).where(m.Guest.family_id == body.family_id).order_by(m.Guest.last_name, m.Guest.first_name)).all()
    taken = {g.seat for g in table.guests if g.seat is not None}
    free = [i for i in range(table.capacity) if i not in taken]
    # unseated guests first, then those seated elsewhere
    movers = [g for g in members if g.table_id is None] + [g for g in members if g.table_id not in (None, table.id)]
    changed = []
    for g in movers:
        if not free:
            break
        g.table_id, g.seat = table.id, free.pop(0)
        changed.append(g)
    db.commit()
    return s.SeatFamilyOut(guests=changed, unplaced=len(movers) - len(changed))


@app.delete("/api/guests/{id}", status_code=204)
def delete_guest(id: int, db: Session = Depends(get_db)):
    db.delete(_get(db, m.Guest, id))
    db.commit()


# ---------- Tables ----------
@app.post("/api/tables", response_model=s.TableOut, status_code=201)
def create_table(body: s.TableIn, db: Session = Depends(get_db)):
    data = body.model_dump()
    if data["kind"] not in CAPACITY:
        raise HTTPException(400, "kind must be round, long or sweetheart")
    data["capacity"] = data["capacity"] or CAPACITY[data["kind"]]
    t = m.Table(**data)
    db.add(t)
    db.commit()
    return t


@app.patch("/api/tables/{id}", response_model=s.TableOut)
def update_table(id: int, body: s.TableUpdate, db: Session = Depends(get_db)):
    t = _get(db, m.Table, id)
    _apply(t, body.model_dump(exclude_unset=True))
    for g in t.guests:
        if g.seat is not None and g.seat >= t.capacity:
            g.table_id, g.seat = None, None
    db.commit()
    return t


@app.delete("/api/tables/{id}", status_code=204)
def delete_table(id: int, db: Session = Depends(get_db)):
    t = _get(db, m.Table, id)
    for g in t.guests:
        g.table_id, g.seat = None, None
    db.delete(t)
    db.commit()


# ---------- Room elements ----------
@app.post("/api/elements", response_model=s.ElementOut, status_code=201)
def create_element(body: s.ElementIn, db: Session = Depends(get_db)):
    e = m.RoomElement(**body.model_dump())
    db.add(e)
    db.commit()
    return e


@app.patch("/api/elements/{id}", response_model=s.ElementOut)
def update_element(id: int, body: s.ElementUpdate, db: Session = Depends(get_db)):
    e = _get(db, m.RoomElement, id)
    _apply(e, body.model_dump(exclude_unset=True))
    db.commit()
    return e


@app.delete("/api/elements/{id}", status_code=204)
def delete_element(id: int, db: Session = Depends(get_db)):
    db.delete(_get(db, m.RoomElement, id))
    db.commit()


@app.get("/api/health")
def health():
    return {"ok": True}


# ---------- Sample data ----------


@app.post("/api/seed", response_model=s.PlanOut)
def seed(db: Session = Depends(get_db)):
    """Reset the room layout (tables and features) to the Brooklands plan. Guests and families are kept but unseated."""
    for g in db.scalars(select(m.Guest)).all():
        g.table_id, g.seat = None, None
    for model in (m.Table, m.RoomElement):
        for row in db.scalars(select(model)).all():
            db.delete(row)
    db.commit()
    room = db.get(m.Room, 1)
    # Estimated from the venue's stated layout (70 rounds, 4 across, 1.5 m centre walkway), all units in cm.
    # Replace with the venue's measured figures when known.
    room.name, room.width, room.height = "Brooklands Suite", 6500, 1500

    # Entrance in the middle of the right hand end wall. A 1.5 m walkway runs from it along the hall
    # to the halfway point, where the dance floor and DJ sit. Rounds go four across (two each side of
    # the walkway) in the entrance half, and four across again in the far half. Bar in the bottom
    # right corner, so the table spot nearest it is left out.
    cols = [200, 525, 975, 1300]
    # 42 rounds: six rows of four in the entrance half, five in the far half, about 4.5 m between rows.
    # Two 16 seater long tables sit just past the dance floor on the far side, nearest the top table.
    entrance_rows = [6150, 5700, 5250, 4800, 4350, 3900]
    far_rows = [2220, 1740, 1260, 780, 300]
    spots = [(x, y) for x in entrance_rows for y in cols if (x, y) != (6150, 1300)]
    spots += [(x, y) for x in far_rows for y in cols]
    tables = []
    for n, (x, y) in enumerate(spots[:42], start=1):
        tables.append(m.Table(name=f"Table {n}", kind="round", capacity=10, x=x, y=y))
    tables.append(m.Table(name="Table 43", kind="long", capacity=16, x=2720, y=380, rotation=90))
    tables.append(m.Table(name="Table 44", kind="long", capacity=16, x=2720, y=1120, rotation=90))
    # Couple's table faces the dance floor from the far wall
    tables.insert(0, m.Table(name="Top table", kind="sweetheart", capacity=2, x=3250, y=1330, rotation=180))
    db.add_all(tables)
    elements = [
        m.RoomElement(kind="entrance", label="Entrance", x=6485, y=750, width=240, height=30, rotation=90),
        m.RoomElement(kind="walkway", label="Walkway 1.5 m", x=5030, y=750, width=2860, height=150),
        m.RoomElement(kind="dancefloor", label="Dance floor", x=3250, y=750, width=700, height=700),
        m.RoomElement(kind="dj", label="DJ booth", x=3250, y=230, width=260, height=120),
        m.RoomElement(kind="cake", label="Cake", x=3650, y=1350, width=100, height=100),
        m.RoomElement(kind="bar", label="Bar", x=6180, y=1410, width=560, height=120),
    ]
    db.add_all(elements)
    db.flush()

    db.commit()
    return get_plan(db)
