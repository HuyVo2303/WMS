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

VN_TZ = timezone(timedelta(hours=7))
ALL_INBOUND = (TransactionType.IN, TransactionType.RETURN, TransactionType.ADJUST_IN)
ALL_OUTBOUND = (TransactionType.OUT, TransactionType.ADJUST_OUT)


def parse_vn_date_range(start_date: Optional[str], end_date: Optional[str]) -> tuple[datetime, datetime]:
    now_vn = datetime.now(VN_TZ)
    if start_date:
        s = datetime.fromisoformat(start_date)
        start_vn = datetime(s.year, s.month, s.day, 0, 0, 0, tzinfo=VN_TZ)
    else:
        d = now_vn - timedelta(days=30)
        start_vn = datetime(d.year, d.month, d.day, 0, 0, 0, tzinfo=VN_TZ)

    if end_date:
        e = datetime.fromisoformat(end_date)
        end_vn = datetime(e.year, e.month, e.day, 23, 59, 59, 999999, tzinfo=VN_TZ)
    else:
        end_vn = datetime(now_vn.year, now_vn.month, now_vn.day, 23, 59, 59, 999999, tzinfo=VN_TZ)

    return start_vn.astimezone(timezone.utc), end_vn.astimezone(timezone.utc)


@router.get("/overview")
def get_overview_kpis(db: Session = Depends(get_db)):
    total_materials = db.execute(select(func.count(Material.id)).where(Material.is_active == True)).scalar_one()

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
        .order_by(Material.material_name)
    ).all()

    in_period = (InvTransaction.transaction_time >= start_dt) & (InvTransaction.transaction_time <= end_dt)

    tx_agg = db.execute(
        select(
            InvTransaction.material_id,
            func.coalesce(
                func.sum(
                    case(
                        (
                            (InvTransaction.transaction_time < start_dt)
                            & (InvTransaction.transaction_type.in_(ALL_INBOUND)),
                            InvTransaction.quantity,
                        ),
                        (
                            (InvTransaction.transaction_time < start_dt)
                            & (InvTransaction.transaction_type.in_(ALL_OUTBOUND)),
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
                        (in_period & (InvTransaction.transaction_type == TransactionType.IN), InvTransaction.quantity),
                        else_=0,
                    )
                ),
                0,
            ).label("total_in"),
            func.coalesce(
                func.sum(
                    case(
                        (in_period & (InvTransaction.transaction_type == TransactionType.OUT), InvTransaction.quantity),
                        else_=0,
                    )
                ),
                0,
            ).label("total_out"),
            func.coalesce(
                func.sum(
                    case(
                        (
                            in_period
                            & (InvTransaction.transaction_type.in_((TransactionType.RETURN, TransactionType.ADJUST_IN))),
                            InvTransaction.quantity,
                        ),
                        (
                            in_period & (InvTransaction.transaction_type == TransactionType.ADJUST_OUT),
                            -InvTransaction.quantity,
                        ),
                        else_=0,
                    )
                ),
                0,
            ).label("other_change"),
        ).group_by(InvTransaction.material_id)
    ).all()

    agg_map = {row.material_id: row for row in tx_agg}

    report = []
    for mat, group_name, unit_name in materials:
        stats = agg_map.get(mat.id)
        opening = Decimal(stats.opening) if stats else Decimal("0")
        total_in = Decimal(stats.total_in) if stats else Decimal("0")
        total_out = Decimal(stats.total_out) if stats else Decimal("0")
        other_change = Decimal(stats.other_change) if stats else Decimal("0")
        closing = opening + total_in - total_out + other_change
        report.append(
            {
                "material_code": mat.material_code,
                "material_name": mat.material_name,
                "group": group_name,
                "unit": unit_name,
                "opening_stock": float(opening),
                "total_in": float(total_in),
                "total_out": float(total_out),
                "other_change": float(other_change),
                "closing_stock": float(closing),
            }
        )
    return report


@router.get("/in-out-stock")
def get_in_out_stock_report(
    start_date: Optional[str] = Query(None, description="YYYY-MM-DD (UTC+7)"),
    end_date: Optional[str] = Query(None, description="YYYY-MM-DD (UTC+7)"),
    db: Session = Depends(get_db),
):
    start_dt, end_dt = parse_vn_date_range(start_date, end_date)
    return build_in_out_stock_rows(db, start_dt, end_dt)


@router.get("/in-out-stock/export")
def export_in_out_stock_excel(
    start_date: Optional[str] = Query(None, description="YYYY-MM-DD (UTC+7)"),
    end_date: Optional[str] = Query(None, description="YYYY-MM-DD (UTC+7)"),
    db: Session = Depends(get_db),
):
    start_dt, end_dt = parse_vn_date_range(start_date, end_date)
    rows = build_in_out_stock_rows(db, start_dt, end_dt)

    wb = Workbook()
    ws = wb.active
    ws.title = "Nhap-Xuat-Ton"
    ws.append(["Mã vật liệu", "Nguyên vật liệu", "Nhóm", "Đơn vị", "Tồn đầu kỳ", "Nhập trong kỳ", "Xuất trong kỳ", "Biến động khác", "Tồn cuối kỳ"])

    for r in rows:
        ws.append([
            r["material_code"],
            r["material_name"],
            r["group"],
            r["unit"],
            r["opening_stock"],
            r["total_in"],
            r["total_out"],
            r["other_change"],
            r["closing_stock"],
        ])

    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)

    label = f"{start_date or '30d'}_{end_date or datetime.now(VN_TZ).strftime('%Y-%m-%d')}"
    filename = f"kalotoys_nhap_xuat_ton_{label}.xlsx"
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )