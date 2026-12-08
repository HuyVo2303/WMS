from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import InvBalance, InvTransaction, Location, Material, TransactionType
from app.schemas import BalanceRead, TransactionCreate, TransactionRead

router = APIRouter(prefix="/api", tags=["Transactions & Stock (Giao dịch & Tồn kho)"])

PREFIX_MAP = {
    TransactionType.IN: "NK",
    TransactionType.OUT: "XK",
    TransactionType.RETURN: "TL",
    TransactionType.TRANSFER: "CV",
    TransactionType.ADJUST_IN: "DC",
    TransactionType.ADJUST_OUT: "DC",
}


def generate_tx_code(db: Session, tx_type: TransactionType) -> str:
    prefix = PREFIX_MAP[tx_type]
    today_str = datetime.now(timezone.utc).strftime("%y%m%d")
    code_prefix = f"{prefix}-{today_str}-"
    count = db.execute(
        select(func.count(InvTransaction.id)).where(InvTransaction.transaction_code.like(f"{code_prefix}%"))
    ).scalar_one()
    return f"{code_prefix}{count + 1:04d}"


def get_or_create_balance(db: Session, material_id: UUID, location_id: UUID) -> InvBalance:
    bal = db.execute(
        select(InvBalance)
        .where(InvBalance.material_id == material_id, InvBalance.location_id == location_id)
        .with_for_update()
    ).scalar_one_or_none()
    if not bal:
        bal = InvBalance(material_id=material_id, location_id=location_id, quantity=Decimal("0"))
        db.add(bal)
        db.flush()
    return bal


@router.post("/transactions", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
def create_transaction(payload: TransactionCreate, db: Session = Depends(get_db)):
    material = db.get(Material, payload.material_id)
    if not material:
        raise HTTPException(status_code=404, detail="Material not found.")

    # 1. Enforce Unit integer vs. decimal rule
    if not material.unit.allow_decimal and payload.quantity % 1 != 0:
        raise HTTPException(
            status_code=400,
            detail=f"Unit '{material.unit.name}' only accepts whole integers.",
        )

    t = payload.transaction_type

    # 2. Enforce required fields by transaction type
    if t in (TransactionType.IN, TransactionType.RETURN, TransactionType.ADJUST_IN) and not payload.to_location_id:
        raise HTTPException(status_code=400, detail="to_location_id is required for inbound movements.")
    if t in (TransactionType.OUT, TransactionType.ADJUST_OUT) and not payload.from_location_id:
        raise HTTPException(status_code=400, detail="from_location_id is required for outbound movements.")
    if t == TransactionType.TRANSFER:
        if not payload.from_location_id or not payload.to_location_id:
            raise HTTPException(status_code=400, detail="Both from_location_id and to_location_id are required.")
        if payload.from_location_id == payload.to_location_id:
            raise HTTPException(status_code=400, detail="Source and destination locations must differ.")
    if t in (TransactionType.OUT, TransactionType.RETURN) and not payload.counterparty:
        raise HTTPException(status_code=400, detail="counterparty (person/department) is required.")
    if t in (TransactionType.ADJUST_IN, TransactionType.ADJUST_OUT) and not payload.reason:
        raise HTTPException(status_code=400, detail="reason is required for stock adjustments.")

    # 3. Validate locations exist & apply atomic stock updates
    if payload.from_location_id:
        if not db.get(Location, payload.from_location_id):
            raise HTTPException(status_code=404, detail="from_location_id not found.")
        from_bal = get_or_create_balance(db, payload.material_id, payload.from_location_id)
        if from_bal.quantity < payload.quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient stock at source slot. Available: {from_bal.quantity}",
            )
        from_bal.quantity -= payload.quantity

    if payload.to_location_id:
        if not db.get(Location, payload.to_location_id):
            raise HTTPException(status_code=404, detail="to_location_id not found.")
        to_bal = get_or_create_balance(db, payload.material_id, payload.to_location_id)
        to_bal.quantity += payload.quantity

    # 4. Write immutable ledger record
    tx = InvTransaction(
        transaction_code=generate_tx_code(db, t),
        **payload.model_dump(),
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return tx


@router.get("/transactions", response_model=list[TransactionRead])
def list_transactions(limit: int = 50, db: Session = Depends(get_db)):
    return (
        db.execute(select(InvTransaction).order_by(InvTransaction.transaction_time.desc()).limit(limit))
        .scalars()
        .all()
    )


@router.get("/balances", response_model=list[BalanceRead])
def list_balances(db: Session = Depends(get_db)):
    return (
        db.execute(select(InvBalance).where(InvBalance.quantity > 0))
        .scalars()
        .all()
    )