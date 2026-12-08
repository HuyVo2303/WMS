from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field
from typing import Optional
from uuid import UUID
from app.models import TransactionType

# MaterialGroup Schema

class GroupCreate(BaseModel):
    name: str = Field(..., max_length=100)

class GroupUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    is_active: Optional[bool] = None

class GroupRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    is_active: bool

# Unit Schema
class UnitCreate(BaseModel):
    name: str = Field(..., max_length=50)
    allow_decimal: bool = False

class UnitUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=50)
    allow_decimal: Optional[bool] = None
    is_active: Optional[bool] = None

class UnitRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    allow_decimal: bool
    is_active: bool

# Material Schema
class MaterialCreate(BaseModel):
    material_code: str = Field(..., min_length=1, max_length=50)
    material_name: str = Field(..., min_length=1, max_length=150)
    group_id: UUID
    unit_id: UUID
    minimum_stock: Optional[Decimal] = Field(None, ge=0)


class MaterialUpdate(BaseModel):
    material_name: Optional[str] = Field(None, min_length=1, max_length=150)
    group_id: Optional[UUID] = None
    minimum_stock: Optional[Decimal] = Field(None, ge=0)
    is_active: Optional[bool] = None


class MaterialRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    material_code: str
    material_name: str
    group_id: UUID
    unit_id: UUID
    minimum_stock: Optional[Decimal]
    is_active: bool


# Location Schema
class LocationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    shelf_id: UUID
    slot_number: int
    location_code: str
    is_active: bool


# Transaction Schema
class TransactionCreate(BaseModel):
    transaction_type: TransactionType
    material_id: UUID
    quantity: Decimal = Field(..., gt=0)
    from_location_id: Optional[UUID] = None
    to_location_id: Optional[UUID] = None
    counterparty: Optional[str] = Field(None, max_length=150)
    reason: Optional[str] = Field(None, max_length=255)
    notes: Optional[str] = Field(None, max_length=500)


class TransactionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    transaction_code: str
    transaction_type: TransactionType
    transaction_time: datetime
    material_id: UUID
    from_location_id: Optional[UUID]
    to_location_id: Optional[UUID]
    quantity: Decimal
    counterparty: Optional[str]
    reason: Optional[str]
    notes: Optional[str]


class BalanceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    material_id: UUID
    location_id: UUID
    quantity: Decimal
    updated_at: datetime