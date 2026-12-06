from decimal import Decimal
from app.database import Base, SessionLocal, engine
from app.models import Location, Material, MaterialGroup, Shelf, Unit, User


def seed():
    print("Creating tables in Neon PostgreSQL...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # 1. Material Groups
        group_names = ["Acrylic", "Gỗ", "Ly và cốc", "Mực in và véc ni", "Phụ kiện"]
        groups = {}
        for name in group_names:
            g = db.query(MaterialGroup).filter_by(name=name).first()
            if not g:
                g = MaterialGroup(name=name)
                db.add(g)
                db.flush()
            groups[name] = g

        # 2. Units
        unit_defs = [("Cái", False), ("Tấm", False), ("Lít", True)]
        units = {}
        for name, allow_dec in unit_defs:
            u = db.query(Unit).filter_by(name=name).first()
            if not u:
                u = Unit(name=name, allow_decimal=allow_dec)
                db.add(u)
                db.flush()
            units[name] = u

        # 3. Shelves (Kệ 1..5) & Locations (1-1..5-6)
        for rack in range(1, 6):
            shelf = db.query(Shelf).filter_by(rack_number=rack).first()
            if not shelf:
                shelf = Shelf(rack_number=rack)
                db.add(shelf)
                db.flush()
            for slot in range(1, 7):
                code = f"{rack}-{slot}"
                loc = db.query(Location).filter_by(location_code=code).first()
                if not loc:
                    db.add(Location(shelf_id=shelf.id, slot_number=slot, location_code=code))

        # 4. Sample Materials (matching Kalotoys WMS screens)
        sample_materials = [
            ("ACR-DEN-3", "Acrylic đen bóng 3 mm", "Acrylic", "Tấm", Decimal("8")),
            ("ACR-GUONG-2", "Acrylic gương bạc 2 mm", "Acrylic", "Tấm", Decimal("5")),
            ("ACR-TRANG-3", "Acrylic trắng sữa 3 mm", "Acrylic", "Tấm", Decimal("10")),
            ("ACR-TRONG-3", "Acrylic trong 3 mm", "Acrylic", "Tấm", Decimal("12")),
            ("ACR-TRONG-5", "Acrylic trong 5 mm", "Acrylic", "Tấm", Decimal("8")),
            ("PLY-BIRCH-3", "Gỗ dán bạch dương 3 mm", "Gỗ", "Tấm", Decimal("10")),
            ("MDF-3-2440", "Gỗ MDF 3 mm", "Gỗ", "Tấm", Decimal("20")),
            ("MDF-5-2440", "Gỗ MDF 5 mm", "Gỗ", "Tấm", Decimal("12")),
            ("COC-SU-TRANG-330", "Cốc sứ trắng 330 ml", "Ly và cốc", "Cái", Decimal("36")),
            ("MUC-UV-DEN", "Mực in UV đen", "Mực in và véc ni", "Lít", Decimal("2")),
            ("MUC-UV-VANG", "Mực in UV vàng", "Mực in và véc ni", "Lít", Decimal("1.5")),
            ("MUC-UV-XANH", "Mực in UV xanh cyan", "Mực in và véc ni", "Lít", Decimal("1.5")),
            ("VECNI-UV-TRONG", "Véc ni UV trong", "Mực in và véc ni", "Lít", None),
            ("KHOEN-INOX-25", "Khoen inox 25 mm", "Phụ kiện", "Cái", Decimal("500")),
            ("NAP-GO-40", "Nắp gỗ 40 mm", "Phụ kiện", "Cái", Decimal("10")),
        ]
        for code, name, grp, unit_name, min_stk in sample_materials:
            if not db.query(Material).filter_by(material_code=code).first():
                db.add(
                    Material(
                        material_code=code,
                        material_name=name,
                        group_id=groups[grp].id,
                        unit_id=units[unit_name].id,
                        minimum_stock=min_stk,
                    )
                )

        # 5. Default Admin User
        if not db.query(User).filter_by(username="admin").first():
            db.add(User(username="admin", role="ADMIN"))

        db.commit()
        print("Seed completed successfully!")
    except Exception as e:
        db.rollback()
        raise e
    finally:
        db.close()


if __name__ == "__main__":
    seed()