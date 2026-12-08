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


@router.post(
    "/transactions/{transaction_id}/reverse",
    response_model=TransactionRead,
    status_code=status.HTTP_201_CREATED,
)
def reverse_transaction(transaction_id: UUID, db: Session = Depends(get_db)):
    orig = db.get(InvTransaction, transaction_id)
    if not orig:
        raise HTTPException(status_code=404, detail="Transaction not found.")

    if orig.transaction_code.startswith("REV-"):
        raise HTTPException(status_code=400, detail="Không thể hoàn tác một phiếu hoàn tác.")

    marker = f"Hoàn tác cho phiếu {orig.transaction_code}"
    already_reversed = db.execute(
        select(InvTransaction.id).where(InvTransaction.reason == marker)
    ).first()
    if already_reversed:
        raise HTTPException(status_code=400, detail="Phiếu này đã được hoàn tác trước đó.")

    # Map original movement to its exact opposite
    if orig.transaction_type in (TransactionType.IN, TransactionType.RETURN, TransactionType.ADJUST_IN):
        rev_type = TransactionType.ADJUST_OUT
        rev_from, rev_to = orig.to_location_id, None
    elif orig.transaction_type in (TransactionType.OUT, TransactionType.ADJUST_OUT):
        rev_type = TransactionType.ADJUST_IN
        rev_from, rev_to = None, orig.from_location_id
    elif orig.transaction_type == TransactionType.TRANSFER:
        rev_type = TransactionType.TRANSFER
        rev_from, rev_to = orig.to_location_id, orig.from_location_id
    else:
        raise HTTPException(status_code=400, detail="Unsupported transaction type.")

    # Deduct from source slot if reversal removes stock
    if rev_from:
        src_bal = db.execute(
            select(InvBalance)
            .where(InvBalance.material_id == orig.material_id, InvBalance.location_id == rev_from)
            .with_for_update()
        ).scalar_one_or_none()
        if not src_bal or src_bal.quantity < orig.quantity:
            raise HTTPException(
                status_code=400,
                detail="Không đủ tồn kho tại ô kệ để hoàn tác phiếu nhập này.",
            )
        src_bal.quantity -= orig.quantity

    # Add to destination slot if reversal restores stock
    if rev_to:
        dst_bal = db.execute(
            select(InvBalance)
            .where(InvBalance.material_id == orig.material_id, InvBalance.location_id == rev_to)
            .with_for_update()
        ).scalar_one_or_none()
        if dst_bal:
            dst_bal.quantity += orig.quantity
        else:
            db.add(InvBalance(material_id=orig.material_id, location_id=rev_to, quantity=orig.quantity))

    rev_tx = InvTransaction(
        transaction_code=f"REV-{orig.transaction_code}",
        transaction_type=rev_type,
        material_id=orig.material_id,
        from_location_id=rev_from,
        to_location_id=rev_to,
        quantity=orig.quantity,
        counterparty=orig.counterparty,
        reason=marker,
        notes=f"Auto-reversal of {orig.transaction_code}",
    )
    db.add(rev_tx)
    db.commit()
    db.refresh(rev_tx)
    return rev_tx