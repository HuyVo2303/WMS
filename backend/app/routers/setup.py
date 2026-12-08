from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Location, Material, MaterialGroup, Shelf, Unit
from app.schemas import (
    GroupCreate, GroupRead, GroupUpdate,
    LocationRead,
    MaterialCreate, MaterialRead, MaterialUpdate,
    UnitCreate, UnitRead,
)

router = APIRouter(prefix="/api/setup", tags=["Setup (Thiết lập kho)"])


# --- Material Groups ---
@router.get("/groups", response_model=list[GroupRead])
def list_groups(db: Session = Depends(get_db)):
    return db.execute(select(MaterialGroup).order_by(MaterialGroup.name)).scalars().all()


@router.post("/groups", response_model=GroupRead, status_code=status.HTTP_201_CREATED)
def create_group(payload: GroupCreate, db: Session = Depends(get_db)):
    obj = MaterialGroup(**payload.model_dump())
    db.add(obj)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Material group already exists.")
    db.refresh(obj)
    return obj


@router.patch("/groups/{group_id}", response_model=GroupRead)
def update_group(group_id: UUID, payload: GroupUpdate, db: Session = Depends(get_db)):
    obj = db.get(MaterialGroup, group_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Group not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(obj, k, v)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Material group name already exists.")
    db.refresh(obj)
    return obj


@router.delete("/groups/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_group(group_id: UUID, db: Session = Depends(get_db)):
    obj = db.get(MaterialGroup, group_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Group not found.")
    db.delete(obj)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Cannot delete group linked to existing materials.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Units ---
@router.get("/units", response_model=list[UnitRead])
def list_units(db: Session = Depends(get_db)):
    return db.execute(select(Unit).order_by(Unit.name)).scalars().all()


@router.post("/units", response_model=UnitRead, status_code=status.HTTP_201_CREATED)
def create_unit(payload: UnitCreate, db: Session = Depends(get_db)):
    obj = Unit(**payload.model_dump())
    db.add(obj)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Unit already exists.")
    db.refresh(obj)
    return obj


@router.delete("/units/{unit_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_unit(unit_id: UUID, db: Session = Depends(get_db)):
    obj = db.get(Unit, unit_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Unit not found.")
    db.delete(obj)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Cannot delete unit linked to existing materials.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Materials ---
@router.get("/materials", response_model=list[MaterialRead])
def list_materials(db: Session = Depends(get_db)):
    return db.execute(select(Material).order_by(Material.material_code)).scalars().all()


@router.post("/materials", response_model=MaterialRead, status_code=status.HTTP_201_CREATED)
def create_material(payload: MaterialCreate, db: Session = Depends(get_db)):
    obj = Material(**payload.model_dump())
    db.add(obj)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Material code exists or invalid group/unit ID.")
    db.refresh(obj)
    return obj


@router.patch("/materials/{material_id}", response_model=MaterialRead)
def update_material(material_id: UUID, payload: MaterialUpdate, db: Session = Depends(get_db)):
    obj = db.get(Material, material_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Material not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(obj, k, v)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Material code exists or invalid group/unit ID.")
    db.refresh(obj)
    return obj


@router.delete("/materials/{material_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_material(material_id: UUID, db: Session = Depends(get_db)):
    obj = db.get(Material, material_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Material not found.")
    db.delete(obj)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Cannot delete material with existing stock or transactions.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Locations & Shelves ---
@router.get("/locations", response_model=list[LocationRead])
def list_locations(db: Session = Depends(get_db)):
    return db.execute(select(Location).order_by(Location.location_code)).scalars().all()


class ShelfCreate(BaseModel):
    rack_number: int = Field(..., ge=1)
    slot_count: int = Field(6, ge=1, le=20)


@router.post("/shelves", status_code=status.HTTP_201_CREATED)
def create_shelf_with_slots(payload: ShelfCreate, db: Session = Depends(get_db)):
    existing = db.execute(
        select(Shelf).where(Shelf.rack_number == payload.rack_number)
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail=f"Kệ số {payload.rack_number} đã tồn tại.")

    shelf = Shelf(rack_number=payload.rack_number)
    db.add(shelf)
    db.flush()

    created_locations = []
    for slot_num in range(1, payload.slot_count + 1):
        loc = Location(
            shelf_id=shelf.id,
            slot_number=slot_num,
            location_code=f"{payload.rack_number}-{slot_num}",
            is_active=True,
        )
        db.add(loc)
        created_locations.append(loc)

    db.commit()
    return {
        "shelf_id": str(shelf.id),
        "rack_number": shelf.rack_number,
        "slots_created": len(created_locations),
    }