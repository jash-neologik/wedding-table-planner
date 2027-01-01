import csv
import io
import socket
from collections import defaultdict

from fastapi import Depends, FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from . import models as m
from . import schemas as s
from .db import Base, engine, get_db

CAPACITY = {"round": 10, "long": 16, "sweetheart": 2}
STATUSES = {"not_invited", "invited", "yes", "no"}
SIDES = {"bride", "groom"}
FAMILY_COLOURS = ["#6F8F6B", "#B8955A", "#C97C7C", "#6C8EAD", "#9C7BB5", "#D29A5B", "#5E9E99", "#A6716B", "#7C8C5A", "#8A7CA8"]

app = FastAPI(title="Wedding Table Planner API")
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+):\d+",
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup() -> None:
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        for table, column, ddl in m.MIGRATIONS:
            cols = {row[1] for row in conn.execute(text(f"PRAGMA table_info({table})"))}
            if column not in cols:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
        conn.execute(text("UPDATE guests SET rsvp = 'invited' WHERE rsvp = 'pending'"))
        conn.execute(text("UPDATE guests SET keep_with = '[]' WHERE keep_with IS NULL"))
        conn.execute(text("UPDATE guests SET keep_apart = '[]' WHERE keep_apart IS NULL"))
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


def _name(g: m.Guest) -> str:
    return f"{g.first_name} {g.last_name}".strip()


# ---------- Whole plan ----------
def _plan(db: Session) -> s.PlanOut:
    return s.PlanOut(
        room=db.get(m.Room, 1),
        families=db.scalars(select(m.Family).order_by(m.Family.name)).all(),
        guests=db.scalars(select(m.Guest).order_by(m.Guest.last_name, m.Guest.first_name)).all(),
        tables=db.scalars(select(m.Table).order_by(m.Table.id)).all(),
        elements=db.scalars(select(m.RoomElement).order_by(m.RoomElement.id)).all(),
    )


@app.get("/api/plan", response_model=s.PlanOut)
def get_plan(db: Session = Depends(get_db)):
    return _plan(db)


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


@app.get("/api/lan-ip")
def lan_ip():
    """The address other devices on the same wifi can use to open the read only view."""
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.connect(("10.255.255.255", 1))
        ip = sock.getsockname()[0]
        sock.close()
    except OSError:
        ip = "127.0.0.1"
    return {"ip": ip}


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
def _validate_guest(data: dict):
    if "rsvp" in data and data["rsvp"] not in STATUSES:
        raise HTTPException(400, "rsvp must be not_invited, invited, yes or no")
    if "invited_by" in data and data["invited_by"] not in SIDES:
        raise HTTPException(400, "invited_by must be bride or groom")


@app.post("/api/guests", response_model=s.GuestOut, status_code=201)
def create_guest(body: s.GuestIn, db: Session = Depends(get_db)):
    data = body.model_dump()
    _validate_guest(data)
    g = m.Guest(**data)
    db.add(g)
    db.commit()
    return g


@app.post("/api/guests/bulk", response_model=list[s.GuestOut], status_code=201)
def create_guests_bulk(body: list[s.GuestIn], db: Session = Depends(get_db)):
    guests = []
    for b in body:
        data = b.model_dump()
        _validate_guest(data)
        guests.append(m.Guest(**data))
    db.add_all(guests)
    db.commit()
    return guests


@app.patch("/api/guests/{id}", response_model=list[s.GuestOut])
def update_guest(id: int, body: s.GuestUpdate, db: Session = Depends(get_db)):
    """Returns the guest plus any plus ones, which follow the host's family, side and status."""
    g = _get(db, m.Guest, id)
    data = body.model_dump(exclude_unset=True)
    _validate_guest(data)
    for key in ("keep_with", "keep_apart"):
        if key in data:
            data[key] = [i for i in data[key] if i != g.id and db.get(m.Guest, i)]
    _apply(g, data)
    changed = [g]
    for p in db.scalars(select(m.Guest).where(m.Guest.plus_one_of == g.id)).all():
        p.family_id, p.invited_by, p.rsvp = g.family_id, g.invited_by, g.rsvp
        p.last_name = _name(g)
        changed.append(p)
    db.commit()
    return changed


@app.put("/api/guests/{id}/plus-ones", response_model=s.PlanOut)
def set_plus_ones(id: int, body: s.PlusOnes, db: Session = Depends(get_db)):
    """Keep exactly `count` placeholder guests attached to this host. Each takes a seat like a real guest."""
    g = _get(db, m.Guest, id)
    if g.plus_one_of is not None:
        raise HTTPException(400, "A plus one cannot have plus ones")
    count = max(0, min(10, body.count))
    existing = db.scalars(select(m.Guest).where(m.Guest.plus_one_of == g.id).order_by(m.Guest.id)).all()
    for extra in existing[count:]:
        db.delete(extra)
    for _ in range(count - len(existing)):
        db.add(m.Guest(first_name="Guest of", last_name=_name(g), family_id=g.family_id, invited_by=g.invited_by,
                       rsvp=g.rsvp, plus_one_of=g.id))
    db.commit()
    return _plan(db)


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


@app.put("/api/seating", response_model=list[s.GuestOut])
def set_seating(body: list[s.SeatRow], db: Session = Depends(get_db)):
    """Set several guests' seats in one go (used by undo). Fails if two guests would share a seat."""
    rows = {r.id: r for r in body}
    guests = [g for g in db.scalars(select(m.Guest)).all()]
    final = {}
    for g in guests:
        r = rows.get(g.id)
        tid, seat = (r.table_id, r.seat) if r else (g.table_id, g.seat)
        if tid is not None:
            if (tid, seat) in final:
                raise HTTPException(409, f"Seat {seat} at table {tid} is claimed twice")
            final[(tid, seat)] = g.id
    changed = []
    for g in guests:
        r = rows.get(g.id)
        if r and (g.table_id, g.seat) != (r.table_id, r.seat):
            g.table_id, g.seat = r.table_id, r.seat
            changed.append(g)
    db.commit()
    return changed


@app.put("/api/tables/{id}/seat-family", response_model=s.SeatFamilyOut)
def seat_family(id: int, body: s.SeatFamily, db: Session = Depends(get_db)):
    """Seat every guest in a family at this table, filling free seats. Members already here stay put."""
    table = _get(db, m.Table, id)
    members = db.scalars(select(m.Guest).where(m.Guest.family_id == body.family_id).order_by(m.Guest.last_name, m.Guest.first_name)).all()
    taken = {g.seat for g in table.guests if g.seat is not None}
    free = [i for i in range(table.capacity) if i not in taken]
    movers = [g for g in members if g.table_id is None] + [g for g in members if g.table_id not in (None, table.id)]
    changed = []
    for g in movers:
        if not free:
            break
        g.table_id, g.seat = table.id, free.pop(0)
        changed.append(g)
    db.commit()
    return s.SeatFamilyOut(guests=changed, unplaced=len(movers) - len(changed))


@app.post("/api/autoseat", response_model=s.PlanOut)
def autoseat(body: s.AutoSeat, db: Session = Depends(get_db)):
    """Seat everyone unseated (or one family), keeping families and keep-with pairs together and
    honouring keep-apart. Declined and not yet invited guests are left out."""
    guests = db.scalars(select(m.Guest)).all()
    by_id = {g.id: g for g in guests}
    tables = db.scalars(select(m.Table).order_by(m.Table.id)).all()
    pool = [g for g in guests if g.table_id is None and g.rsvp in ("invited", "yes")]
    if body.family_id is not None:
        pool = [g for g in pool if g.family_id == body.family_id]
    pool_ids = {g.id for g in pool}

    # Union find: family, keep_with and plus ones all bind people into one group
    parent = {g.id: g.id for g in pool}

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(a, b):
        if a in parent and b in parent:
            parent[find(a)] = find(b)

    fam_first: dict[int, int] = {}
    for g in pool:
        if g.family_id is not None:
            if g.family_id in fam_first:
                union(g.id, fam_first[g.family_id])
            else:
                fam_first[g.family_id] = g.id
        for other in g.keep_with:
            union(g.id, other)
        if g.plus_one_of is not None:
            union(g.id, g.plus_one_of)
    groups: dict[int, list[m.Guest]] = defaultdict(list)
    for g in pool:
        groups[find(g.id)].append(g)
    # A keep-apart pair inside one family cannot share a group: pull the second person out on their own
    split_out: list[list[m.Guest]] = []
    for group in groups.values():
        ids = {g.id for g in group}
        for g in list(group):
            if g in group and any(o in ids and o != g.id and by_id[o] in group for o in g.keep_apart):
                group.remove(g)
                split_out.append([g])
    ordered = sorted([grp for grp in groups.values() if grp] + split_out, key=len, reverse=True)

    seated_at: dict[int, list[m.Guest]] = defaultdict(list)
    for g in guests:
        if g.table_id is not None:
            seated_at[g.table_id].append(g)
    free: dict[int, list[int]] = {}
    for t in tables:
        taken = {g.seat for g in seated_at[t.id]}
        free[t.id] = [i for i in range(t.capacity) if i not in taken]

    def conflicts(group, tid) -> bool:
        there = seated_at[tid]
        for g in group:
            for other in there:
                if other.id in g.keep_apart or g.id in other.keep_apart:
                    return True
        return False

    def place(g, tid):
        g.table_id, g.seat = tid, free[tid].pop(0)
        seated_at[tid].append(g)

    for group in ordered:
        fams = {g.family_id for g in group if g.family_id is not None}
        candidates = [t for t in tables if len(free[t.id]) >= len(group) and not conflicts(group, t.id)]
        if candidates:
            # prefer a table where this family already has people, then the tightest fit
            def score(t):
                same_family = any(x.family_id in fams for x in seated_at[t.id])
                return (0 if same_family else 1, len(free[t.id]) - len(group), t.id)
            best = min(candidates, key=score)
            for g in group:
                place(g, best.id)
            continue
        # no single table fits: split across tables with the most room, keeping people together where possible
        remaining = list(group)
        for t in sorted(tables, key=lambda t: -len(free[t.id])):
            if not remaining:
                break
            if conflicts(remaining, t.id):
                continue
            while remaining and free[t.id]:
                place(remaining.pop(0), t.id)
    db.commit()
    return _plan(db)


@app.delete("/api/guests/{id}", status_code=204)
def delete_guest(id: int, db: Session = Depends(get_db)):
    g = _get(db, m.Guest, id)
    for p in db.scalars(select(m.Guest).where(m.Guest.plus_one_of == g.id)).all():
        db.delete(p)
    for other in db.scalars(select(m.Guest)).all():
        if id in (other.keep_with or []):
            other.keep_with = [i for i in other.keep_with if i != id]
        if id in (other.keep_apart or []):
            other.keep_apart = [i for i in other.keep_apart if i != id]
    db.delete(g)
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


# ---------- Excel export / import ----------
STATUS_LABEL = {"not_invited": "Not invited", "invited": "Invited", "yes": "Attending", "no": "Declined"}
STATUS_FROM_LABEL = {v.lower(): k for k, v in STATUS_LABEL.items()} | {"pending": "invited", "yes": "yes", "no": "no", "accepted": "yes", "declined": "no", "invited": "invited", "not invited": "not_invited"}


@app.get("/api/export.xlsx")
def export_xlsx(db: Session = Depends(get_db)):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter

    plan = _plan(db)
    fam = {f.id: f.name for f in plan.families}
    tab = {t.id: t for t in plan.tables}
    wb = Workbook()
    head_font = Font(bold=True, color="FFFFFF", name="Calibri")
    head_fill = PatternFill("solid", fgColor="2F4A3A")

    def sheet(ws, headers, rows):
        ws.append(headers)
        for c in ws[1]:
            c.font, c.fill = head_font, head_fill
        for r in rows:
            ws.append(r)
        for i, h in enumerate(headers, start=1):
            width = max([len(str(h))] + [len(str(r[i - 1])) for r in rows if r[i - 1] is not None]) + 2
            ws.column_dimensions[get_column_letter(i)].width = min(40, width)
        ws.freeze_panes = "A2"

    ws = wb.active
    ws.title = "Guests"
    sheet(ws, ["ID", "First name", "Last name", "Family", "Invited by", "Status", "Table", "Seat", "Meal", "Dietary", "Child", "High chair", "Plus one of", "Notes"], [
        [g.id, g.first_name, g.last_name, fam.get(g.family_id, ""), g.invited_by.title(), STATUS_LABEL.get(g.rsvp, g.rsvp),
         tab[g.table_id].name if g.table_id in tab else "", (g.seat + 1) if g.seat is not None else "", g.meal, g.dietary,
         "Yes" if g.is_child else "", "Yes" if g.high_chair else "", g.last_name if g.plus_one_of else "", g.notes]
        for g in plan.guests
    ])

    by_table = defaultdict(list)
    for g in plan.guests:
        if g.table_id is not None:
            by_table[g.table_id].append(g)
    rows = []
    for t in plan.tables:
        seated = sorted(by_table[t.id], key=lambda g: g.seat or 0)
        if not seated:
            rows.append([t.name, t.kind.title(), t.capacity, 0, "", "", "", "", ""])
        for g in seated:
            rows.append([t.name, t.kind.title(), t.capacity, len(seated), g.seat + 1, f"{g.first_name} {g.last_name}".strip(), fam.get(g.family_id, ""), g.meal, g.dietary])
    sheet(wb.create_sheet("By table"), ["Table", "Shape", "Seats", "Seated", "Seat", "Guest", "Family", "Meal", "Dietary"], rows)

    meals = sorted({g.meal for g in plan.guests if g.meal})
    rows = []
    for t in plan.tables:
        counts = defaultdict(int)
        for g in by_table[t.id]:
            counts[g.meal or "(none)"] += 1
        rows.append([t.name, len(by_table[t.id])] + [counts.get(mo, 0) for mo in meals] + [counts.get("(none)", 0)])
    total = ["Total", len([g for g in plan.guests if g.table_id is not None])] + [sum(r[2 + i] for r in rows) for i in range(len(meals) + 1)]
    sheet(wb.create_sheet("Meals"), ["Table", "Seated"] + meals + ["No choice"], rows + [total])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                             headers={"Content-Disposition": 'attachment; filename="seating-plan.xlsx"'})


def _rows_from_upload(file: UploadFile) -> list[dict]:
    raw = file.file.read()
    name = (file.filename or "").lower()
    if name.endswith(".csv") or name.endswith(".txt"):
        text_ = raw.decode("utf-8-sig", errors="replace")
        reader = csv.reader(io.StringIO(text_))
        rows = [r for r in reader if any(c.strip() for c in r)]
    else:
        from openpyxl import load_workbook
        wb = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
        ws = wb.active
        rows = [[("" if c is None else str(c)) for c in r] for r in ws.iter_rows(values_only=True)]
        rows = [r for r in rows if any(c.strip() for c in r)]
    if not rows:
        return []
    headers = [h.strip().lower() for h in rows[0]]
    return [dict(zip(headers, [c.strip() for c in r])) for r in rows[1:]]


def _pick(row: dict, *keys: str) -> str:
    for k in keys:
        if k in row and row[k]:
            return row[k]
    return ""


@app.post("/api/import", response_model=s.ImportOut)
def import_guests(file: UploadFile, db: Session = Depends(get_db)):
    """Import or update guests from .xlsx or .csv (the Excel export round trips).
    Rows with an ID update that guest, renames included. Rows without an ID match by name, and
    add a new guest if nobody matches. Only columns present in the file are applied. Family, Invited by,
    Status, Meal, Dietary, Child, High chair and Notes are updated; Table and Seat move people when filled
    in and unseat them when the Table cell is blank. Deleting a row does not delete the guest."""
    rows = _rows_from_upload(file)
    if not rows:
        raise HTTPException(400, "No rows found. The first row must be column headings.")
    headers = set(rows[0].keys())
    has = lambda *names: any(n in headers for n in names)  # noqa: E731
    yes = lambda v: v.strip().lower() in ("yes", "y", "true", "1", "x")  # noqa: E731

    families = {f.name.lower(): f for f in db.scalars(select(m.Family)).all()}
    all_guests = db.scalars(select(m.Guest)).all()
    by_id = {g.id: g for g in all_guests}
    by_name = {_name(g).lower(): g for g in all_guests}
    tables = {t.name.lower(): t for t in db.scalars(select(m.Table)).all()}
    occupied = {(g.table_id, g.seat): g.id for g in all_guests if g.table_id is not None}
    added = updated = skipped = created = 0
    problems: list[str] = []

    def family_for(name: str):
        nonlocal created
        if not name:
            return None
        fam = families.get(name.lower())
        if fam is None:
            fam = m.Family(name=name, colour=FAMILY_COLOURS[len(families) % len(FAMILY_COLOURS)])
            db.add(fam)
            db.flush()
            families[name.lower()] = fam
            created += 1
        return fam

    for row in rows:
        first = _pick(row, "first name", "first", "firstname")
        last = _pick(row, "last name", "last", "surname", "lastname")
        if not first and not last:
            full = _pick(row, "name", "guest", "full name")
            if full:
                first, _, last = full.partition(" ")
        raw_id = _pick(row, "id")
        g = None
        if raw_id.strip().isdigit():
            g = by_id.get(int(raw_id))
            if g is None:
                problems.append(f"ID {raw_id} ({first} {last}) is not in the plan, so it was added as a new guest")
        if g is None and (first or last):
            g = by_name.get(f"{first} {last}".strip().lower())
        if not first and not last and g is None:
            skipped += 1
            continue

        if g is None:
            g = m.Guest(first_name=first, last_name=last)
            db.add(g)
            added += 1
        else:
            updated += 1
            if first or last:
                g.first_name, g.last_name = first, last
        if has("family", "group", "household"):
            fam = family_for(_pick(row, "family", "group", "household"))
            g.family_id = fam.id if fam else None
        if has("invited by", "side"):
            g.invited_by = "bride" if _pick(row, "invited by", "side").lower().startswith("b") else "groom"
        if has("status", "rsvp"):
            g.rsvp = STATUS_FROM_LABEL.get(_pick(row, "status", "rsvp").lower(), "invited")
        if has("meal", "meal choice"):
            g.meal = _pick(row, "meal", "meal choice")
        if has("dietary", "dietary needs", "diet", "allergies"):
            g.dietary = _pick(row, "dietary", "dietary needs", "diet", "allergies")
        if has("child", "is child"):
            g.is_child = yes(_pick(row, "child", "is child"))
        if has("high chair", "highchair"):
            g.high_chair = yes(_pick(row, "high chair", "highchair"))
        if has("notes", "note"):
            g.notes = _pick(row, "notes", "note")
        db.flush()
        by_id[g.id] = g
        by_name[_name(g).lower()] = g

        if has("table"):
            tname = _pick(row, "table")
            old = (g.table_id, g.seat)
            if not tname:
                g.table_id, g.seat = None, None
            else:
                t = tables.get(tname.lower())
                if t is None:
                    problems.append(f"{_name(g)}: no table called '{tname}'")
                    continue
                want = _pick(row, "seat")
                seat = int(float(want)) - 1 if want.replace(".", "", 1).isdigit() else None
                if seat is not None and not (0 <= seat < t.capacity):
                    problems.append(f"{_name(g)}: seat {want} is not on {t.name}, first free seat used")
                    seat = None
                if seat is not None and occupied.get((t.id, seat), g.id) != g.id:
                    problems.append(f"{_name(g)}: seat {want} at {t.name} already taken, first free seat used")
                    seat = None
                if seat is None:
                    free = [i for i in range(t.capacity) if occupied.get((t.id, i), g.id) == g.id]
                    if not free:
                        problems.append(f"{_name(g)}: {t.name} is full, left where they were")
                        continue
                    seat = free[0]
                g.table_id, g.seat = t.id, seat
            if old != (g.table_id, g.seat):
                occupied.pop(old, None)
                if g.table_id is not None:
                    occupied[(g.table_id, g.seat)] = g.id
    db.commit()
    return s.ImportOut(plan=_plan(db), added=added, updated=updated, skipped=skipped, families_created=created, problems=problems)


# ---------- Backup / restore ----------
@app.get("/api/backup", response_model=s.PlanOut)
def backup(db: Session = Depends(get_db)):
    return _plan(db)


@app.post("/api/restore", response_model=s.PlanOut)
def restore(body: s.PlanOut, db: Session = Depends(get_db)):
    """Replace everything with a backup file. Ids are kept so seats, families and plus ones still line up."""
    for model in (m.Guest, m.Table, m.RoomElement, m.Family):
        for row in db.scalars(select(model)).all():
            db.delete(row)
    db.flush()
    room = db.get(m.Room, 1)
    room.name, room.width, room.height, room.meal_options = body.room.name, body.room.width, body.room.height, body.room.meal_options
    db.add_all(m.Family(**f.model_dump()) for f in body.families)
    db.add_all(m.Table(**t.model_dump()) for t in body.tables)
    db.add_all(m.RoomElement(**e.model_dump()) for e in body.elements)
    db.flush()
    hosts = [g for g in body.guests if g.plus_one_of is None]
    extras = [g for g in body.guests if g.plus_one_of is not None]
    db.add_all(m.Guest(**g.model_dump()) for g in hosts)
    db.flush()
    db.add_all(m.Guest(**g.model_dump()) for g in extras)
    db.commit()
    return _plan(db)


# ---------- Layout reset ----------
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
    # Estimated from the venue's stated layout, all units in cm. Replace with measured figures when known.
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
    db.commit()
    return _plan(db)
