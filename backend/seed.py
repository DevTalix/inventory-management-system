from app.db import SessionLocal
from app.models import Business, User, UserRole
from app.auth import get_password_hash

def main() -> None:
    db = SessionLocal()
    try:
        business = Business(name="Demo Store")
        db.add(business)
        db.flush()

        owner = User(
            business_id=business.id,
            email="owner@demo.local",
            full_name="Demo Owner",
            role=UserRole.OWNER.value,
            password_hash=get_password_hash("password123")
        )
        db.add(owner)

        manager = User(
            business_id=business.id,
            email="manager@demo.local",
            full_name="Demo Manager",
            role=UserRole.MANAGER.value,
            password_hash=get_password_hash("manager123")
        )
        db.add(manager)

        stockkeeper = User(
            business_id=business.id,
            email="stockkeeper@demo.local",
            full_name="Demo Stockkeeper",
            role=UserRole.STOCKKEEPER.value,
            password_hash=get_password_hash("stock123")
        )
        db.add(stockkeeper)

        cashier = User(
            business_id=business.id,
            email="cashier@demo.local",
            full_name="Demo Cashier",
            role=UserRole.CASHIER.value,
            password_hash=get_password_hash("cashier123")
        )
        db.add(cashier)
        
        db.commit()
        print(f"business_id={business.id}")
        print(f"owner_id={owner.id}, manager_id={manager.id}, stockkeeper_id={stockkeeper.id}, cashier_id={cashier.id}")
    finally:
        db.close()

if __name__ == "__main__":
    main()