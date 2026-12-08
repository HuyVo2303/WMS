from datetime import datetime, timedelta, timezone
from decimal import Decimal
from io import BytesIO
from typing import Optional
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import InvBalance, InvTransaction, Material, MaterialGroup, TransactionType, Unit

router = APIRouter(prefix="/api/reports", tags=["Analytics & Reports (Báo cáo & Thống kê)"])

INBOUND_TYPES = (TransactionType.IN, TransactionType.RETURN, TransactionType.ADJUST_IN)
OUTBOUND_TYPES = (TransactionType.OUT, TransactionType.ADJUST_OUT)


@router.get("/overview")
def get_overview_kpis(db: Session = Depends(get_db)):
    total_materials = db.execute(select(func.count(Material.id)).where(Material.is_active == True)).scalar_one()

    # Subquery: total current stock per material
    stock_subq = (
        select(
            InvBalance.material_id,
            func.coalesce(func.sum(InvBalance.quantity), 0).label("total_qty"),
        )
        .group_by(InvBalance.material_id)
        .subquery()
    )

    low_stock_count = db.execute(
        select(func.count(Material.id))
        .outerjoin(stock_subq, Material.id == stock_subq.c.material_id)
        .where(
            Material.is_active == True,
            Material.minimum_stock.is_not(None),
            func.coalesce(stock_subq.c.total_qty, 0) < Material.minimum_stock,
        )
    ).scalar_one()

    seven_days_ago = datetime.now(timezone.utc) - timedelta(days=7)
    tx_last_7_days = db.execute(
        select(func.count(InvTransaction.id)).where(InvTransaction.transaction_time >= seven_days_ago)
    ).scalar_one()

    return {
        "total_materials": total_materials,
        "low_stock_count": low_stock_count,
        "transactions_last_7_days": tx_last_7_days,
    }


@router.get("/alerts")
def get_low_stock_alerts(db: Session = Depends(get_db)):
    stock_subq = (
        select(
            InvBalance.material_id,
            func.coalesce(func.sum(InvBalance.quantity), 0).label("total_qty"),
        )
        .group_by(InvBalance.material_id)
        .subquery()
    )

    rows = db.execute(
        select(
            Material.material_code,
            Material.material_name,
            Unit.name.label("unit_name"),
            func.coalesce(stock_subq.c.total_qty, 0).label("current_stock"),
            Material.minimum_stock,
        )
        .join(Unit, Material.unit_id == Unit.id)
        .outerjoin(stock_subq, Material.id == stock_subq.c.material_id)
        .where(
            Material.is_active == True,
            Material.minimum_stock.is_not(None),
            func.coalesce(stock_subq.c.total_qty, 0) < Material.minimum_stock,
        )
        .order_by(Material.material_code)
    ).all()

    return [
        {
            "material_code": r.material_code,
            "material_name": r.material_name,
            "unit": r.unit_name,
            "current_stock": float(r.current_stock),
            "minimum_stock": float(r.minimum_stock),
            "shortage": float(r.minimum_stock - r.current_stock),
        }
        for r in rows
    ]


def build_in_out_stock_rows(db: Session, start_dt: datetime, end_dt: datetime):
    materials = db.execute(
        select(Material, MaterialGroup.name.label("group_name"), Unit.name.label("unit_name"))
        .join(MaterialGroup, Material.group_id == MaterialGroup.id)
        .join(Unit, Material.unit_id == Unit.id)
        .order_by(Material.material_code)
    ).all()

    # Aggregate movements before start_dt (for opening stock) and within [start_dt, end_dt]
    tx_agg = db.execute(
        select(
            InvTransaction.material_id,
            func.coalesce(
                func.sum(
                    case(
                        (
                            (InvTransaction.transaction_time < start_dt)
                            & (InvTransaction.transaction_type.in_(INBOUND_TYPES)),
                            InvTransaction.quantity,
                        ),
                        (
                            (InvTransaction.transaction_time < start_dt)
                            & (InvTransaction.transaction_type.in_(OUTBOUND_TYPES)),
                            -InvTransaction.quantity,
                        ),
                        else_=0,
                    )
                ),
                0,
            ).label("opening"),
            func.coalesce(
                func.sum(
                    case(
                        (
                            (InvTransaction.transaction_time >= start_dt)
                            & (InvTransaction.transaction_time <= end_dt)
                            & (InvTransaction.transaction_type.in_(INBOUND_TYPES)),
                            InvTransaction.quantity,
                        ),
                        else_=0,
                    )
                ),
                0,
            ).label("total_in"),
            func.coalesce(
                func.sum(
                    case(
                        (
                            (InvTransaction.transaction_time >= start_dt)
                            & (InvTransaction.transaction_time <= end_dt)
                            & (InvTransaction.transaction_type.in_(OUTBOUND_TYPES)),
                            InvTransaction.quantity,
                        ),
                        else_=0,
                    )
                ),
                0,
            ).label("total_out"),
        ).group_by(InvTransaction.material_id)
    ).all()

    agg_map = {row.material_id: row for row in tx_agg}

    report = []
    for mat, group_name, unit_name in materials:
        stats = agg_map.get(mat.id)
        opening = Decimal(stats.opening) if stats else Decimal("0")
        total_in = Decimal(stats.total_in) if stats else Decimal("0")
        total_out = Decimal(stats.total_out) if stats else Decimal("0")
        closing = opening + total_in - total_out
        report.append(
            {
                "material_code": mat.material_code,
                "material_name": mat.material_name,
                "group": group_name,
                "unit": unit_name,
                "opening_stock": float(opening),
                "total_in": float(total_in),
                "total_out": float(total_out),
                "closing_stock": float(closing),
            }
        )
    return report


@router.get("/in-out-stock")
def get_in_out_stock_report(
    start_date: Optional[str] = Query(None, description="YYYY-MM-DD (defaults to 30 days ago)"),
    end_date: Optional[str] = Query(None, description="YYYY-MM-DD (defaults to today)"),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    start_dt = (
        datetime.fromisoformat(start_date).replace(tzinfo=timezone.utc)
        if start_date
        else now - timedelta(days=30)
    )
    end_dt = (
        datetime.fromisoformat(end_date).replace(hour=23, minute=59, second=59, tzinfo=timezone.utc)
        if end_date
        else now
    )
    return build_in_out_stock_rows(db, start_dt, end_dt)


@router.get("/in-out-stock/export")
def export_in_out_stock_excel(
    start_date: Optional[str] = Query(None, description="YYYY-MM-DD"),
    end_date: Optional[str] = Query(None, description="YYYY-MM-DD"),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    start_dt = (
        datetime.fromisoformat(start_date).replace(tzinfo=timezone.utc)
        if start_date
        else now - timedelta(days=30)
    )
    end_dt = (
        datetime.fromisoformat(end_date).replace(hour=23, minute=59, second=59, tzinfo=timezone.utc)
        if end_date
        else now
    )
    rows = build_in_out_stock_rows(db, start_dt, end_dt)

    wb = Workbook()
    ws = wb.active
    ws.title = "Nhap-Xuat-Ton"
    ws.append(["Material Code", "Material Name", "Group", "Unit", "Opening", "In", "Out", "Closing"])

    for r in rows:
        ws.append([
            r["material_code"],
            r["material_name"],
            r["group"],
            r["unit"],
            r["opening_stock"],
            r["total_in"],
            r["total_out"],
            r["closing_stock"],
        ])

    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)

    filename = f"kalotoys_in_out_stock_{now.strftime('%Y%m%d')}.xlsx"
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )