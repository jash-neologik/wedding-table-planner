from sqlalchemy import JSON, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class Room(Base):
    __tablename__ = "room"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), default="Reception")
    width: Mapped[float] = mapped_column(Float, default=6500)
    height: Mapped[float] = mapped_column(Float, default=1500)
    meal_options: Mapped[str] = mapped_column(Text, default="Meat, Vegetarian, Vegan, Child")


class Family(Base):
    __tablename__ = "families"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    colour: Mapped[str] = mapped_column(String(9), default="#7A8F6E")
    side: Mapped[str] = mapped_column(String(20), default="shared")
    guests: Mapped[list["Guest"]] = relationship(back_populates="family")


class Table(Base):
    __tablename__ = "tables"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    kind: Mapped[str] = mapped_column(String(20))  # round | long | sweetheart
    capacity: Mapped[int] = mapped_column(Integer)
    x: Mapped[float] = mapped_column(Float, default=200)
    y: Mapped[float] = mapped_column(Float, default=200)
    rotation: Mapped[float] = mapped_column(Float, default=0)
    guests: Mapped[list["Guest"]] = relationship(back_populates="table")


class Guest(Base):
    __tablename__ = "guests"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    first_name: Mapped[str] = mapped_column(String(80))
    last_name: Mapped[str] = mapped_column(String(80), default="")
    family_id: Mapped[int | None] = mapped_column(ForeignKey("families.id", ondelete="SET NULL"), nullable=True)
    table_id: Mapped[int | None] = mapped_column(ForeignKey("tables.id", ondelete="SET NULL"), nullable=True)
    seat: Mapped[int | None] = mapped_column(Integer, nullable=True)
    rsvp: Mapped[str] = mapped_column(String(20), default="invited")  # not_invited | invited | yes | no
    invited_by: Mapped[str] = mapped_column(String(10), default="groom")  # bride | groom
    meal: Mapped[str] = mapped_column(String(40), default="")
    dietary: Mapped[str] = mapped_column(Text, default="")
    is_child: Mapped[bool] = mapped_column(Integer, default=False)
    high_chair: Mapped[bool] = mapped_column(Integer, default=False)
    plus_one_of: Mapped[int | None] = mapped_column(ForeignKey("guests.id", ondelete="CASCADE"), nullable=True)
    keep_with: Mapped[list] = mapped_column(JSON, default=list)   # guest ids
    keep_apart: Mapped[list] = mapped_column(JSON, default=list)  # guest ids
    notes: Mapped[str] = mapped_column(Text, default="")
    family: Mapped["Family | None"] = relationship(back_populates="guests")
    table: Mapped["Table | None"] = relationship(back_populates="guests")


class RoomElement(Base):
    __tablename__ = "room_elements"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    kind: Mapped[str] = mapped_column(String(30))
    label: Mapped[str] = mapped_column(String(120), default="")
    x: Mapped[float] = mapped_column(Float, default=100)
    y: Mapped[float] = mapped_column(Float, default=100)
    width: Mapped[float] = mapped_column(Float, default=200)
    height: Mapped[float] = mapped_column(Float, default=120)
    rotation: Mapped[float] = mapped_column(Float, default=0)


# Columns added after the first release. Applied at startup to existing databases.
MIGRATIONS = [
    ("room", "meal_options", "TEXT DEFAULT 'Meat, Vegetarian, Vegan, Child'"),
    ("guests", "invited_by", "VARCHAR(10) DEFAULT 'groom'"),
    ("guests", "high_chair", "INTEGER DEFAULT 0"),
    ("guests", "plus_one_of", "INTEGER REFERENCES guests(id) ON DELETE CASCADE"),
    ("guests", "keep_with", "JSON DEFAULT '[]'"),
    ("guests", "keep_apart", "JSON DEFAULT '[]'"),
]
