from sqlalchemy import Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class Room(Base):
    __tablename__ = "room"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), default="Reception")
    width: Mapped[float] = mapped_column(Float, default=1600)
    height: Mapped[float] = mapped_column(Float, default=1000)


class Family(Base):
    __tablename__ = "families"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    colour: Mapped[str] = mapped_column(String(9), default="#7A8F6E")
    side: Mapped[str] = mapped_column(String(20), default="shared")  # partner1 | partner2 | shared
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
    rsvp: Mapped[str] = mapped_column(String(20), default="pending")  # pending | yes | no
    meal: Mapped[str] = mapped_column(String(40), default="")
    dietary: Mapped[str] = mapped_column(Text, default="")
    is_child: Mapped[bool] = mapped_column(Integer, default=False)
    notes: Mapped[str] = mapped_column(Text, default="")
    family: Mapped["Family | None"] = relationship(back_populates="guests")
    table: Mapped["Table | None"] = relationship(back_populates="guests")


class RoomElement(Base):
    __tablename__ = "room_elements"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    kind: Mapped[str] = mapped_column(String(30))  # dj | dancefloor | bar | stage | entrance | cake | gifts | wall | custom
    label: Mapped[str] = mapped_column(String(120), default="")
    x: Mapped[float] = mapped_column(Float, default=100)
    y: Mapped[float] = mapped_column(Float, default=100)
    width: Mapped[float] = mapped_column(Float, default=200)
    height: Mapped[float] = mapped_column(Float, default=120)
    rotation: Mapped[float] = mapped_column(Float, default=0)
