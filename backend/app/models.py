import enum
import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class TransactionType(str, enum.Enum):
    IN = "IN"
    OUT = "OUT"
    RETURN = "RETURN"
    TRANSFER = "TRANSFER"
    ADJUST_IN = "ADJUST_IN"
    ADJUST_OUT = "ADJUST_OUT"


class MaterialGroup(Base):
    __tablename__ = "material_groups"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(100), unique=True, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    materials = relationship("Material", back_populates="group")


class Unit(Base):
    __tablename__ = "units"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(50), unique=True, nullable=False)
    allow_decimal = Column(Boolean, default=False, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    materials = relationship("Material", back_populates="unit")


class Material(Base):
    __tablename__ = "materials"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    material_code = Column(String(50), unique=True, nullable=False, index=True)
    material_name = Column(String(150), nullable=False)
    group_id = Column(UUID(as_uuid=True), ForeignKey("material_groups.id", ondelete="RESTRICT"), nullable=False)
    unit_id = Column(UUID(as_uuid=True), ForeignKey("units.id", ondelete="RESTRICT"), nullable=False)
    minimum_stock = Column(Numeric(12, 3), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("minimum_stock IS NULL OR minimum_stock >= 0", name="ck_material_min_stock_non_neg"),
    )

    group = relationship("MaterialGroup", back_populates="materials")
    unit = relationship("Unit", back_populates="materials")
    balances = relationship("InvBalance", back_populates="material")
    transactions = relationship("InvTransaction", back_populates="material")


class Shelf(Base):
    __tablename__ = "shelves"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    rack_number = Column(Integer, unique=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    locations = relationship("Location", back_populates="shelf")


class Location(Base):
    __tablename__ = "locations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    shelf_id = Column(UUID(as_uuid=True), ForeignKey("shelves.id", ondelete="RESTRICT"), nullable=False)
    slot_number = Column(Integer, nullable=False)
    location_code = Column(String(20), unique=True, nullable=False, index=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("shelf_id", "slot_number", name="uq_shelf_slot"),
    )

    shelf = relationship("Shelf", back_populates="locations")
    balances = relationship("InvBalance", back_populates="location")


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    username = Column(String(50), unique=True, nullable=False)
    role = Column(String(30), default="WAREHOUSE", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    transactions = relationship("InvTransaction", back_populates="user")


class InvBalance(Base):
    __tablename__ = "inv_balances"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    material_id = Column(UUID(as_uuid=True), ForeignKey("materials.id", ondelete="RESTRICT"), nullable=False)
    location_id = Column(UUID(as_uuid=True), ForeignKey("locations.id", ondelete="RESTRICT"), nullable=False)
    quantity = Column(Numeric(12, 3), default=0, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("material_id", "location_id", name="uq_balance_material_location"),
        CheckConstraint("quantity >= 0", name="ck_balance_quantity_non_neg"),
    )

    material = relationship("Material", back_populates="balances")
    location = relationship("Location", back_populates="balances")


class InvTransaction(Base):
    __tablename__ = "inv_transactions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    transaction_code = Column(String(40), unique=True, nullable=False, index=True)
    transaction_type = Column(Enum(TransactionType, name="transaction_type_enum"), nullable=False)
    transaction_time = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    material_id = Column(UUID(as_uuid=True), ForeignKey("materials.id", ondelete="RESTRICT"), nullable=False)
    from_location_id = Column(UUID(as_uuid=True), ForeignKey("locations.id", ondelete="RESTRICT"), nullable=True)
    to_location_id = Column(UUID(as_uuid=True), ForeignKey("locations.id", ondelete="RESTRICT"), nullable=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=True)
    quantity = Column(Numeric(12, 3), nullable=False)
    counterparty = Column(String(150), nullable=True)
    reason = Column(String(255), nullable=True)
    notes = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_transaction_quantity_pos"),
    )

    material = relationship("Material", back_populates="transactions")
    user = relationship("User", back_populates="transactions")