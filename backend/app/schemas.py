from pydantic import BaseModel, ConfigDict


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class RoomOut(ORM):
    id: int
    name: str
    width: float
    height: float


class RoomUpdate(BaseModel):
    name: str | None = None
    width: float | None = None
    height: float | None = None


class FamilyIn(BaseModel):
    name: str
    colour: str = "#7A8F6E"
    side: str = "shared"


class FamilyUpdate(BaseModel):
    name: str | None = None
    colour: str | None = None
    side: str | None = None


class FamilyOut(ORM):
    id: int
    name: str
    colour: str
    side: str


class GuestIn(BaseModel):
    first_name: str
    last_name: str = ""
    family_id: int | None = None
    rsvp: str = "pending"
    meal: str = ""
    dietary: str = ""
    is_child: bool = False
    notes: str = ""


class GuestUpdate(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    family_id: int | None = None
    rsvp: str | None = None
    meal: str | None = None
    dietary: str | None = None
    is_child: bool | None = None
    notes: str | None = None


class GuestOut(ORM):
    id: int
    first_name: str
    last_name: str
    family_id: int | None
    table_id: int | None
    seat: int | None
    rsvp: str
    meal: str
    dietary: str
    is_child: bool
    notes: str


class SeatAssign(BaseModel):
    table_id: int | None
    seat: int | None


class SeatFamily(BaseModel):
    family_id: int


class SeatFamilyOut(BaseModel):
    guests: list[GuestOut]
    unplaced: int


class TableIn(BaseModel):
    name: str
    kind: str
    capacity: int | None = None
    x: float = 200
    y: float = 200
    rotation: float = 0


class TableUpdate(BaseModel):
    name: str | None = None
    kind: str | None = None
    capacity: int | None = None
    x: float | None = None
    y: float | None = None
    rotation: float | None = None


class TableOut(ORM):
    id: int
    name: str
    kind: str
    capacity: int
    x: float
    y: float
    rotation: float


class ElementIn(BaseModel):
    kind: str
    label: str = ""
    x: float = 100
    y: float = 100
    width: float = 200
    height: float = 120
    rotation: float = 0


class ElementUpdate(BaseModel):
    kind: str | None = None
    label: str | None = None
    x: float | None = None
    y: float | None = None
    width: float | None = None
    height: float | None = None
    rotation: float | None = None


class ElementOut(ORM):
    id: int
    kind: str
    label: str
    x: float
    y: float
    width: float
    height: float
    rotation: float


class Position(BaseModel):
    id: int
    x: float
    y: float
    rotation: float | None = None


class LayoutUpdate(BaseModel):
    tables: list[Position] = []
    elements: list[Position] = []


class PlanOut(BaseModel):
    room: RoomOut
    families: list[FamilyOut]
    guests: list[GuestOut]
    tables: list[TableOut]
    elements: list[ElementOut]
