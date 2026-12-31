import csv
import io
from datetime import datetime, timezone, date
from decimal import Decimal
from fastapi import Query
from datetime import date

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.auth import (
    authenticate_user,
    create_access_token,
    get_current_manager_or_owner,
    get_current_owner,
    get_current_stockkeeper_or_higher,
    get_current_user,
)
from app.config import get_settings
from app.db import get_db
from app.models import (MovementType, Payment, Product, Sale, SaleItem, StockMovement, User, Supplier, Batch,
                        PurchaseOrder, PurchaseOrderItem, SupplierPayment)

app = FastAPI(title="StockLedger API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    sku: str = Field(min_length=1, max_length=64)
    barcode: str | None = Field(default=None, max_length=128)
    category: str | None = Field(default=None, max_length=120)
    unit: str = Field(default="piece", min_length=1, max_length=32)
    image_data: str | None = Field(default=None, max_length=2_000_000)
    description: str | None = None
    selling_price: Decimal = Field(ge=0)
    cost: Decimal = Field(ge=0)
    reorder_level: int = Field(ge=0, default=0)
    reorder_quantity: int = Field(ge=1, default=10)
    supplier_id: int | None = None


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    sku: str | None = Field(default=None, min_length=1, max_length=64)
    barcode: str | None = Field(default=None, max_length=128)
    category: str | None = Field(default=None, max_length=120)
    unit: str | None = Field(default=None, min_length=1, max_length=32)
    image_data: str | None = Field(default=None, max_length=2_000_000)
    description: str | None = None
    selling_price: Decimal | None = Field(default=None, ge=0)
    cost: Decimal | None = Field(default=None, ge=0)
    reorder_level: int | None = Field(default=None, ge=0)
    reorder_quantity: int | None = Field(default=None, ge=1)
    supplier_id: int | None = None
    active: bool | None = None


class ReceiveStock(BaseModel):
    quantity: int = Field(gt=0)
    note: str | None = None
    expiry_date: date | None = None 


class SaleItemCreate(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)


class SaleCreate(BaseModel):
    items: list[SaleItemCreate] = Field(min_length=1)
    discount_amount: Decimal = Field(default=Decimal("0"), ge=0)
    amount_paid: Decimal | None = Field(default=None, ge=0)
    payment_method: str = "cash"
    payment_reference: str | None = Field(default=None, max_length=120)


class PaymentCreate(BaseModel):
    amount: Decimal = Field(gt=0)
    method: str
    reference: str | None = Field(default=None, max_length=120)


class SaleReturnItemCreate(BaseModel):
    sale_item_id: int
    quantity: int = Field(gt=0)


class SaleReturnCreate(BaseModel):
    items: list[SaleReturnItemCreate] = Field(min_length=1)
    reason: str = Field(min_length=2, max_length=500)
    refund_method: str = "cash"
    refund_reference: str | None = Field(default=None, max_length=120)


class SaleCancelCreate(BaseModel):
    reason: str = Field(min_length=2, max_length=500)
    refund_method: str = "cash"
    refund_reference: str | None = Field(default=None, max_length=120)


class AdjustStock(BaseModel):
    new_quantity: int = Field(ge=0)
    note: str = Field(min_length=1)


class SupplierCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    contact_email: str | None = None
    phone: str | None = None
    lead_time_days: int = 0


class PurchaseOrderItemCreate(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)
    unit_cost: Decimal = Field(ge=0)


class PurchaseOrderCreate(BaseModel):
    supplier_id: int
    items: list[PurchaseOrderItemCreate] = Field(min_length=1)
    note: str | None = None


class PurchaseReceiveItem(BaseModel):
    item_id: int
    quantity: int = Field(gt=0)


class PurchaseReceive(BaseModel):
    items: list[PurchaseReceiveItem] = Field(min_length=1)


class SupplierPaymentCreate(BaseModel):
    amount: Decimal = Field(gt=0)
    method: str = "cash"
    reference: str | None = Field(default=None, max_length=120)


@app.get("/")
def read_root() -> dict[str, str]:
    return {"status": "ok", "service": "StockLedger API"}


@app.post("/token")
def login_for_access_token(
    form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)
):
    user = authenticate_user(db, form_data.username, form_data.password)
    if not user:
        raise HTTPException(status_code=401, detail="Incorrect email or password")

    access_token = create_access_token(
        data={"sub": user.email, "role": user.role, "name": user.full_name}
    )
    return {"access_token": access_token, "token_type": "bearer"}

@app.get("/restock-report")
def get_restock_report(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_owner),
) -> list[dict]:
    # Find all products that are at or below reorder level
    low_products = db.execute(
        select(Product).where(
            Product.business_id == current_user.business_id,
            Product.stock_quantity <= Product.reorder_level,
            Product.archived_at.is_(None)
        )
    ).scalars().all()

    report = []
    for p in low_products:
        supplier = db.get(Supplier, p.supplier_id) if p.supplier_id else None
        
        report.append({
            "product_name": p.name,
            "sku": p.sku,
            "current_stock": p.stock_quantity,
            "reorder_quantity": p.reorder_quantity,
            "unit_cost": str(p.cost),
            "total_cost": str(p.cost * p.reorder_quantity),
            "supplier_name": supplier.name if supplier else "No Supplier Assigned",
            "supplier_email": supplier.contact_email if supplier else None,
            "supplier_phone": supplier.phone if supplier else None,
        })
        
    return report

@app.get("/products")
def list_products(
    include_archived: bool = False,
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> list[dict]:
    query = select(Product).where(Product.business_id == current_user.business_id)
    if not include_archived:
        query = query.where(Product.archived_at.is_(None))
    rows = db.execute(query.order_by(Product.name)).scalars().all()
    return [_serialize(p) for p in rows]


@app.post("/products", status_code=201)
def create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_owner),
) -> dict:
    product = Product(
        business_id=current_user.business_id,
        supplier_id=payload.supplier_id,
        name=payload.name,
        sku=payload.sku,
        barcode=payload.barcode or None,
        category=payload.category or None,
        unit=payload.unit,
        image_data=payload.image_data,
        description=payload.description,
        selling_price=payload.selling_price,
        cost=payload.cost,
        reorder_level=payload.reorder_level,
        reorder_quantity=payload.reorder_quantity,
    )
    db.add(product)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="SKU or barcode already exists for this business")
    db.refresh(product)
    return _serialize(product)


@app.patch("/products/{product_id}")
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_owner),
) -> dict:
    product = db.execute(select(Product).where(
        Product.id == product_id,
        Product.business_id == current_user.business_id,
    )).scalars().first()
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")

    changes = payload.model_dump(exclude_unset=True)
    active = changes.pop("active", None)
    if active is not None:
        product.archived_at = None if active else datetime.now(timezone.utc)
    if "barcode" in changes and not changes["barcode"]:
        changes["barcode"] = None
    if "category" in changes and not changes["category"]:
        changes["category"] = None
    for key, value in changes.items():
        setattr(product, key, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="SKU or barcode already exists for this business")
    db.refresh(product)
    return _serialize(product)


@app.post("/products/import")
async def import_products_csv(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_owner),
) -> dict:
    raw = await request.body()
    if len(raw) > 5_000_000:
        raise HTTPException(status_code=413, detail="CSV file must be 5 MB or smaller")
    try:
        text = raw.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text))
        if not reader.fieldnames or not {"name", "sku", "selling_price", "cost"}.issubset(set(reader.fieldnames)):
            raise HTTPException(status_code=400, detail="CSV needs name, sku, selling_price, and cost columns")
        rows = list(reader)
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="CSV must use UTF-8 encoding")
    if len(rows) > 1000:
        raise HTTPException(status_code=400, detail="Import up to 1,000 products at a time")

    imported = 0
    errors: list[dict] = []
    for line, row in enumerate(rows, start=2):
        try:
            clean_row = {str(k).strip(): (v.strip() if isinstance(v, str) else v) for k, v in row.items() if k}
            if not clean_row.get("supplier_id"):
                clean_row["supplier_id"] = None
            if not clean_row.get("unit"):
                clean_row["unit"] = "piece"
            if not clean_row.get("reorder_level"):
                clean_row["reorder_level"] = 0
            if not clean_row.get("reorder_quantity"):
                clean_row["reorder_quantity"] = 10
            payload = ProductCreate(**clean_row)
            product = Product(
                business_id=current_user.business_id,
                supplier_id=payload.supplier_id,
                name=payload.name,
                sku=payload.sku,
                barcode=payload.barcode or None,
                category=payload.category or None,
                unit=payload.unit,
                description=payload.description,
                selling_price=payload.selling_price,
                cost=payload.cost,
                reorder_level=payload.reorder_level,
                reorder_quantity=payload.reorder_quantity,
            )
            db.add(product)
            db.commit()
            imported += 1
        except (ValidationError, IntegrityError, ValueError, TypeError) as exc:
            db.rollback()
            detail = exc.errors()[0]["msg"] if isinstance(exc, ValidationError) else "SKU or barcode already exists"
            errors.append({"line": line, "detail": detail})
    return {"imported": imported, "failed": len(errors), "errors": errors}


@app.delete("/products/{product_id}", status_code=204)
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_owner),
):
    product = db.execute(
        select(Product).where(
            Product.id == product_id,
            Product.business_id == current_user.business_id
        )
    ).scalars().first()
    
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")

    try:
        db.delete(product)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400, 
            detail="Cannot delete product because it has sales history. Please archive it instead."
        )
    return None


@app.post("/products/{product_id}/receive", status_code=201)
def receive_stock(
    product_id: int,
    payload: ReceiveStock,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_stockkeeper_or_higher),
) -> dict:
    product = db.execute(
        select(Product).where(
            Product.id == product_id,
            Product.business_id == current_user.business_id
        )
    ).scalars().first()
    
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")

    product.stock_quantity += payload.quantity
    
    # CREATE THE BATCH
    if payload.expiry_date:
        new_batch = Batch(
            product_id=product.id,
            quantity_received=payload.quantity,
            quantity_remaining=payload.quantity,
            expiry_date=payload.expiry_date,
        )
        db.add(new_batch)

    movement = StockMovement(
        product_id=product.id,
        user_id=current_user.id,
        movement_type=MovementType.RECEIVED.value,
        quantity_change=payload.quantity,
        note=payload.note,
        occurred_at=datetime.now(timezone.utc),
    )
    db.add(movement)
    db.commit()
    db.refresh(product)
    return _serialize(product)

@app.post("/products/{product_id}/adjust", status_code=200)
def adjust_stock(
    product_id: int,
    payload: AdjustStock,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_stockkeeper_or_higher),
) -> dict:
    product = db.execute(
        select(Product).where(
            Product.id == product_id,
            Product.business_id == current_user.business_id
        )
    ).scalars().first()
    
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")

    difference = payload.new_quantity - product.stock_quantity
    
    if difference == 0:
        return _serialize(product)

    product.stock_quantity = payload.new_quantity
    
    movement = StockMovement(
        product_id=product.id,
        user_id=current_user.id,
        movement_type=MovementType.ADJUSTED.value,
        quantity_change=difference,
        note=f"Count adjustment: {payload.note}",
        occurred_at=datetime.now(timezone.utc),
    )
    db.add(movement)
    db.commit()
    db.refresh(product)
    return _serialize(product)


@app.post("/sales", status_code=201)
def create_sale(
    payload: SaleCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    if payload.payment_method not in {"cash", "mobile_money", "other"}:
        raise HTTPException(status_code=400, detail="Payment method must be cash, mobile_money, or other")
    if payload.discount_amount and current_user.role not in {"owner", "manager"}:
        raise HTTPException(status_code=403, detail="Discounts require manager or owner access")

    items_by_id: dict[int, int] = {}
    for item in payload.items:
        items_by_id[item.product_id] = items_by_id.get(item.product_id, 0) + item.quantity

    subtotal = Decimal("0.00")
    sale_items = []
    now = datetime.now(timezone.utc)

    for product_id, quantity in items_by_id.items():
        product = db.execute(
            select(Product).where(
                Product.id == product_id,
                Product.business_id == current_user.business_id,
                Product.archived_at.is_(None),
            ).with_for_update()
        ).scalars().first()

        if product is None:
            raise HTTPException(status_code=404, detail=f"Product {product_id} not found or inactive")
        if product.stock_quantity < quantity:
            raise HTTPException(status_code=400, detail=f"Not enough stock for {product.name}")

        product.stock_quantity -= quantity

        # FIFO DEDUCTION: Get batches with remaining stock, oldest expiry first
        batches = db.execute(
            select(Batch)
            .where(Batch.product_id == product.id, Batch.quantity_remaining > 0)
            .order_by(Batch.expiry_date.asc().nulls_last(), Batch.created_at.asc())
        ).scalars().all()

        qty_to_deduct = quantity
        for batch in batches:
            if qty_to_deduct <= 0:
                break
            deduct = min(batch.quantity_remaining, qty_to_deduct)
            batch.quantity_remaining -= deduct
            qty_to_deduct -= deduct

        movement = StockMovement(
            product_id=product.id,
            user_id=current_user.id, 
            movement_type=MovementType.SALE.value,
            quantity_change=-quantity,
            occurred_at=now,
        )
        db.add(movement)

        subtotal += product.selling_price * quantity
        sale_items.append(SaleItem(
            product_id=product.id,
            quantity=quantity,
            unit_price=product.selling_price,
            unit_cost=product.cost,
            product_name=product.name,
            unit=product.unit,
        ))

    if payload.discount_amount > subtotal:
        raise HTTPException(status_code=400, detail="Discount cannot exceed the sale subtotal")
    total = subtotal - payload.discount_amount
    amount_paid = total if payload.amount_paid is None else payload.amount_paid
    if amount_paid > total:
        raise HTTPException(status_code=400, detail="Amount paid cannot exceed the sale total")

    sale = Sale(user_id=current_user.id, total=total, discount_amount=payload.discount_amount, status="completed", occurred_at=now, items=sale_items)
    db.add(sale)
    db.flush()
    if amount_paid > 0:
        db.add(Payment(sale_id=sale.id, user_id=current_user.id, amount=amount_paid, method=payload.payment_method,
                       kind="payment", reference=payload.payment_reference, occurred_at=now))
    db.commit()
    db.refresh(sale)
    return _serialize_sale(sale)


@app.get("/sales")
def list_sales(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    sales = db.execute(
        select(Sale).join(User, Sale.user_id == User.id)
        .where(User.business_id == current_user.business_id, Sale.status != "cancelled")
        .options(selectinload(Sale.items), selectinload(Sale.payments))
        .order_by(Sale.occurred_at.desc()).limit(limit)
    ).scalars().all()
    return [_serialize_sale(sale) for sale in sales]


@app.post("/sales/{sale_id}/payments", status_code=201)
def add_sale_payment(
    sale_id: int,
    payload: PaymentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    if current_user.role not in {"owner", "manager", "cashier"}:
        raise HTTPException(status_code=403, detail="Only sales staff can record customer payments")
    if payload.method not in {"cash", "mobile_money", "other"}:
        raise HTTPException(status_code=400, detail="Payment method must be cash, mobile_money, or other")
    sale = _get_sale_for_business(db, sale_id, current_user.business_id, lock=True)
    if sale.status == "cancelled":
        raise HTTPException(status_code=400, detail="Cancelled sales cannot receive payments")
    due = _sale_balance_due(sale)
    if payload.amount > due:
        raise HTTPException(status_code=400, detail="Payment exceeds the remaining balance")
    db.add(Payment(sale_id=sale.id, user_id=current_user.id, amount=payload.amount, method=payload.method,
                   kind="payment", reference=payload.reference, occurred_at=datetime.now(timezone.utc)))
    db.commit()
    db.refresh(sale)
    return _serialize_sale(sale)


@app.post("/sales/{sale_id}/returns")
def return_sale_items(
    sale_id: int,
    payload: SaleReturnCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_manager_or_owner),
) -> dict:
    if payload.refund_method not in {"cash", "mobile_money", "other"}:
        raise HTTPException(status_code=400, detail="Refund method must be cash, mobile_money, or other")
    sale = _get_sale_for_business(db, sale_id, current_user.business_id, lock=True)
    if sale.status == "cancelled":
        raise HTTPException(status_code=400, detail="Cancelled sales cannot be returned")
    item_map = {item.id: item for item in sale.items}
    subtotal = sum((item.unit_price * item.quantity for item in sale.items), Decimal("0.00"))
    return_value = Decimal("0.00")
    now = datetime.now(timezone.utc)
    for requested in payload.items:
        item = item_map.get(requested.sale_item_id)
        if item is None:
            raise HTTPException(status_code=404, detail="Sale item was not found")
        if requested.quantity > item.quantity - item.quantity_returned:
            raise HTTPException(status_code=400, detail=f"Return quantity exceeds the unreturned amount for {item.product_name}")
        item.quantity_returned += requested.quantity
        product = db.execute(select(Product).where(Product.id == item.product_id).with_for_update()).scalars().first()
        product.stock_quantity += requested.quantity
        db.add(StockMovement(product_id=product.id, user_id=current_user.id, movement_type="sale_return",
                             quantity_change=requested.quantity, note=f"Sale #{sale.id} return: {payload.reason}", occurred_at=now))
        item_subtotal = item.unit_price * requested.quantity
        discount_share = (sale.discount_amount / subtotal * item_subtotal) if subtotal else Decimal("0.00")
        return_value += item_subtotal - discount_share

    return_value = return_value.quantize(Decimal("0.01"))
    net_paid = _sale_net_paid(sale)
    refund = min(return_value, net_paid)
    if refund > 0:
        db.add(Payment(sale_id=sale.id, user_id=current_user.id, amount=refund, method=payload.refund_method,
                       kind="refund", reference=payload.refund_reference, occurred_at=now))
    if all(item.quantity_returned == item.quantity for item in sale.items):
        sale.status = "returned"
    elif any(item.quantity_returned for item in sale.items):
        sale.status = "partially_returned"
    db.commit()
    db.refresh(sale)
    return {**_serialize_sale(sale), "refund_amount": str(refund)}


@app.post("/sales/{sale_id}/cancel")
def cancel_sale(
    sale_id: int,
    payload: SaleCancelCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_manager_or_owner),
) -> dict:
    if payload.refund_method not in {"cash", "mobile_money", "other"}:
        raise HTTPException(status_code=400, detail="Refund method must be cash, mobile_money, or other")
    sale = _get_sale_for_business(db, sale_id, current_user.business_id, lock=True)
    if sale.status == "cancelled":
        raise HTTPException(status_code=400, detail="Sale is already cancelled")
    now = datetime.now(timezone.utc)
    for item in sale.items:
        quantity_to_restore = item.quantity - item.quantity_returned
        if quantity_to_restore <= 0:
            continue
        product = db.execute(select(Product).where(Product.id == item.product_id).with_for_update()).scalars().first()
        product.stock_quantity += quantity_to_restore
        db.add(StockMovement(product_id=product.id, user_id=current_user.id, movement_type="sale_cancel",
                             quantity_change=quantity_to_restore, note=f"Sale #{sale.id} cancelled: {payload.reason}", occurred_at=now))
        item.quantity_returned = item.quantity
    refund = _sale_net_paid(sale)
    if refund > 0:
        db.add(Payment(sale_id=sale.id, user_id=current_user.id, amount=refund, method=payload.refund_method,
                       kind="refund", reference=payload.refund_reference, occurred_at=now))
    sale.status = "cancelled"
    db.commit()
    db.refresh(sale)
    return {**_serialize_sale(sale), "refund_amount": str(refund)}

@app.get("/dashboard")
def get_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_manager_or_owner),
) -> dict:
    total_products = db.execute(
        select(Product).where(
            Product.business_id == current_user.business_id,
            Product.archived_at.is_(None)
        )
    ).scalars().all()

    low_stock = [p for p in total_products if p.stock_quantity <= p.reorder_level]

    all_sales = db.execute(
        select(Sale)
        .join(User, Sale.user_id == User.id)
        .where(User.business_id == current_user.business_id, Sale.status != "cancelled")
        .options(selectinload(Sale.items))
        .order_by(Sale.occurred_at.desc())
    ).scalars().all()

    product_sales: dict[int, int] = {}
    product_names: dict[int, str] = {}
    for sale in all_sales:
        for item in sale.items:
            sold_quantity = item.quantity - item.quantity_returned
            product_sales[item.product_id] = product_sales.get(item.product_id, 0) + sold_quantity
            product_names[item.product_id] = item.product_name

    slow_movers = [
        p.name for p in total_products 
        if p.id not in product_sales and p.stock_quantity > 0
    ]
    slow_moving_name = slow_movers[0] if slow_movers else "None"
    today = datetime.now().astimezone().date()
    sales_today = [s for s in all_sales if s.occurred_at.astimezone().date() == today and s.status == "completed"]
    revenue_today = sum((_sale_total_after_returns(s) for s in sales_today), Decimal("0.00"))
    cogs_today = sum((item.unit_cost * (item.quantity - item.quantity_returned)
                      for sale in sales_today for item in sale.items), Decimal("0.00"))
    gross_profit_today = revenue_today - cogs_today
    inventory_value = sum((product.cost * product.stock_quantity for product in total_products), Decimal("0.00"))

    orders = db.execute(select(PurchaseOrder).where(
        PurchaseOrder.business_id == current_user.business_id
    ).options(selectinload(PurchaseOrder.items), selectinload(PurchaseOrder.payments))).scalars().all()
    supplier_balance_due = sum((_purchase_balance(order) for order in orders), Decimal("0.00"))
    best_products = [{"product_name": product_names[product_id], "quantity_sold": quantity}
                     for product_id, quantity in sorted(product_sales.items(), key=lambda entry: entry[1], reverse=True)[:5]
                     if quantity > 0]

    return {
        "total_active_products": len(total_products),
        "low_stock_count": len(low_stock),
        "low_stock_products": [{"id": p.id, "name": p.name, "sku": p.sku, "stock_quantity": p.stock_quantity,
                                "reorder_level": p.reorder_level, "unit": p.unit}
                               for p in sorted(low_stock, key=lambda p: p.stock_quantity - p.reorder_level)[:6]],
        "sales_today_count": len(sales_today),
        "revenue_today": str(revenue_today),
        "cogs_today": str(cogs_today),
        "gross_profit_today": str(gross_profit_today),
        "inventory_value": str(inventory_value),
        "supplier_balance_due": str(supplier_balance_due),
        "best_products": best_products,
        "recent_sales": [_serialize_sale(sale) for sale in all_sales[:6]],
        "slow_moving_name": slow_moving_name,
        "slow_mover_count": len(slow_movers),
    }


@app.get("/sales/export")
def export_sales_csv(
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_owner)
):
    query = (
        select(Sale)
        .join(User, Sale.user_id == User.id)
        .where(User.business_id == current_user.business_id)
    )

    if start_date:
        query = query.where(Sale.occurred_at >= start_date)
    if end_date:
        from datetime import timedelta
        query = query.where(Sale.occurred_at < end_date + timedelta(days=1))

    all_sales = db.execute(query.order_by(Sale.occurred_at.desc())).scalars().all()

    # Calculate totals for the header
    total_revenue = sum((s.total for s in all_sales), Decimal("0.00"))
    total_cogs = Decimal("0.00")
    
    # Prepare the CSV in memory
    output = io.StringIO()
    writer = csv.writer(output)
    
    # --- PROFESSIONAL SUMMARY HEADER ---
    writer.writerow(["STOCKLEDGER FINANCIAL REPORT"])
    writer.writerow([f"Generated By: {current_user.full_name} ({current_user.email})"])
    writer.writerow([f"Date Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}"])
    
    date_range_str = "All Time"
    if start_date and end_date:
        date_range_str = f"{start_date} to {end_date}"
    elif start_date:
        date_range_str = f"From {start_date}"
    elif end_date:
        date_range_str = f"Up to {end_date}"
        
    writer.writerow([f"Reporting Period: {date_range_str}"])
    writer.writerow([]) # Empty line
    
    writer.writerow([f"Total Revenue: ${total_revenue:.2f}"])
    writer.writerow([]) # Empty line

    # --- DATA TABLE HEADERS ---
    writer.writerow([
        "Sale ID", "Date & Time", "Staff Email", 
        "Product Name", "SKU", "Quantity", "Unit Price", "Line Total"
    ])
    
    # --- DATA ROWS ---
    for sale in all_sales:
        user = db.get(User, sale.user_id)
        user_email = user.email if user else "Unknown"
        date_str = sale.occurred_at.astimezone().strftime("%Y-%m-%d %H:%M:%S")
        items = db.execute(select(SaleItem).where(SaleItem.sale_id == sale.id)).scalars().all()
        
        for item in items:
            product = db.get(Product, item.product_id)
            product_name = product.name if product else "Deleted Product"
            sku = product.sku if product else "N/A"
            line_total = item.quantity * item.unit_price
            
            if product:
                total_cogs += (product.cost * item.quantity)

            writer.writerow([
                sale.id, date_str, user_email, product_name, sku,
                item.quantity, f"{item.unit_price:.2f}", f"{line_total:.2f}"
            ])
    
    # --- SUMMARY FOOTER ---
    gross_profit = total_revenue - total_cogs
    writer.writerow([])
    writer.writerow(["GRAND TOTALS"])
    writer.writerow(["Total Items Sold:", sum(item.quantity for sale in all_sales for item in db.execute(select(SaleItem).where(SaleItem.sale_id == sale.id)).scalars().all())])
    writer.writerow([f"Total Revenue: ${total_revenue:.2f}"])
    writer.writerow([f"Total Cost of Goods: ${total_cogs:.2f}"])
    writer.writerow([f"Gross Profit: ${gross_profit:.2f}"])
        
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=stockledger_report.csv"}
    )

from fastapi import Query
from datetime import date

@app.get("/sales/export")
def export_sales_csv(
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_owner)
):
    query = (
        select(Sale)
        .join(User, Sale.user_id == User.id)
        .where(User.business_id == current_user.business_id)
    )

    # Apply date filters
    if start_date:
        query = query.where(Sale.occurred_at >= start_date)
    if end_date:
        # Add 1 day so we include sales on the end_date itself
        from datetime import timedelta
        query = query.where(Sale.occurred_at < end_date + timedelta(days=1))

    all_sales = db.execute(query.order_by(Sale.occurred_at.desc())).scalars().all()

    output = io.StringIO()
    writer = csv.writer(output)
    
    writer.writerow([
        "Sale ID", "Date & Time", "Staff Email", 
        "Product Name", "SKU", "Quantity", "Unit Price", "Line Total"
    ])
    
    for sale in all_sales:
        user = db.get(User, sale.user_id)
        user_email = user.email if user else "Unknown"
        date_str = sale.occurred_at.astimezone().strftime("%Y-%m-%d %H:%M:%S")
        items = db.execute(select(SaleItem).where(SaleItem.sale_id == sale.id)).scalars().all()
        
        for item in items:
            product = db.get(Product, item.product_id)
            product_name = product.name if product else "Deleted Product"
            sku = product.sku if product else "N/A"
            line_total = item.quantity * item.unit_price
            
            writer.writerow([
                sale.id, date_str, user_email, product_name, sku,
                item.quantity, f"{item.unit_price:.2f}", f"{line_total:.2f}"
            ])
        
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=stockledger_sales_export.csv"}
    )
@app.get("/reports/summary")
def get_reports_summary(
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_owner)
) -> dict:
    query = (
        select(Sale)
        .join(User, Sale.user_id == User.id)
        .where(User.business_id == current_user.business_id, Sale.status != "cancelled")
        .options(selectinload(Sale.items))
    )

    if start_date:
        query = query.where(Sale.occurred_at >= start_date)
    if end_date:
        from datetime import timedelta
        query = query.where(Sale.occurred_at < end_date + timedelta(days=1))

    sales = db.execute(query).scalars().all()

    total_revenue = sum((_sale_total_after_returns(s) for s in sales), Decimal("0.00"))
    total_cogs = Decimal("0.00")
    
    for sale in sales:
        for item in sale.items:
            total_cogs += (item.unit_cost * (item.quantity - item.quantity_returned))

    gross_profit = total_revenue - total_cogs

    return {
        "sales_count": len(sales),
        "total_revenue": str(total_revenue),
        "total_cogs": str(total_cogs),
        "gross_profit": str(gross_profit),
    }

@app.get("/suppliers")
def list_suppliers(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> list[dict]:
    suppliers = db.execute(
        select(Supplier).where(Supplier.business_id == current_user.business_id)
    ).scalars().all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "contact_email": s.contact_email,
            "phone": s.phone,
            "lead_time_days": s.lead_time_days,
        }
        for s in suppliers
    ]


@app.post("/suppliers", status_code=201)
def create_supplier(
    payload: SupplierCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_owner),
) -> dict:
    supplier = Supplier(
        business_id=current_user.business_id,
        name=payload.name,
        contact_email=payload.contact_email,
        phone=payload.phone,
        lead_time_days=payload.lead_time_days,
    )
    db.add(supplier)
    db.commit()
    db.refresh(supplier)
    return {"id": supplier.id, "name": supplier.name}


@app.delete("/suppliers/{supplier_id}", status_code=204)
def delete_supplier(
    supplier_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_owner),
):
    supplier = db.execute(
        select(Supplier).where(
            Supplier.id == supplier_id,
            Supplier.business_id == current_user.business_id
        )
    ).scalars().first()
    
    if supplier is None:
        raise HTTPException(status_code=404, detail="Supplier not found")

    linked_orders = db.execute(select(PurchaseOrder.id).where(PurchaseOrder.supplier_id == supplier.id).limit(1)).first()
    if linked_orders:
        raise HTTPException(status_code=400, detail="Supplier has purchase history and cannot be deleted")
        
    products = db.execute(select(Product).where(Product.supplier_id == supplier.id)).scalars().all()
    for p in products:
        p.supplier_id = None
        
    db.delete(supplier)
    db.commit()
    return None


@app.post("/purchase-orders", status_code=201)
def create_purchase_order(
    payload: PurchaseOrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_manager_or_owner),
) -> dict:
    supplier = db.execute(select(Supplier).where(
        Supplier.id == payload.supplier_id,
        Supplier.business_id == current_user.business_id,
    )).scalars().first()
    if supplier is None:
        raise HTTPException(status_code=404, detail="Supplier not found")
    order = PurchaseOrder(business_id=current_user.business_id, supplier_id=supplier.id,
                          created_by=current_user.id, ordered_at=datetime.now(timezone.utc), note=payload.note)
    db.add(order)
    db.flush()
    for requested in payload.items:
        product = db.execute(select(Product).where(
            Product.id == requested.product_id,
            Product.business_id == current_user.business_id,
            Product.archived_at.is_(None),
        )).scalars().first()
        if product is None:
            raise HTTPException(status_code=404, detail=f"Product {requested.product_id} not found or inactive")
        order.items.append(PurchaseOrderItem(product_id=product.id, quantity_ordered=requested.quantity,
                                             unit_cost=requested.unit_cost))
    db.commit()
    return _serialize_purchase_order(order)


@app.get("/purchase-orders")
def list_purchase_orders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    orders = db.execute(select(PurchaseOrder).where(
        PurchaseOrder.business_id == current_user.business_id,
    ).options(selectinload(PurchaseOrder.items), selectinload(PurchaseOrder.payments), selectinload(PurchaseOrder.supplier))
      .order_by(PurchaseOrder.ordered_at.desc()).limit(100)).scalars().all()
    return [_serialize_purchase_order(order) for order in orders]


@app.post("/purchase-orders/{order_id}/receive")
def receive_purchase_order(
    order_id: int,
    payload: PurchaseReceive,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_stockkeeper_or_higher),
) -> dict:
    order = _get_purchase_order(db, order_id, current_user.business_id, lock=True)
    if order.status == "received":
        raise HTTPException(status_code=400, detail="This order has already been fully received")
    items = {item.id: item for item in order.items}
    now = datetime.now(timezone.utc)
    for received in payload.items:
        item = items.get(received.item_id)
        if item is None:
            raise HTTPException(status_code=404, detail="Purchase order item not found")
        remaining = item.quantity_ordered - item.quantity_received
        if received.quantity > remaining:
            raise HTTPException(status_code=400, detail=f"Received quantity exceeds remaining quantity for {item.product.name}")
        item.quantity_received += received.quantity
        product = db.execute(select(Product).where(Product.id == item.product_id).with_for_update()).scalars().first()
        product.stock_quantity += received.quantity
        product.cost = item.unit_cost
        db.add(StockMovement(product_id=product.id, user_id=current_user.id, movement_type=MovementType.RECEIVED.value,
                             quantity_change=received.quantity, note=f"Purchase order #{order.id}", occurred_at=now))
    order.status = "received" if all(item.quantity_received == item.quantity_ordered for item in order.items) else "partial"
    db.commit()
    return _serialize_purchase_order(_get_purchase_order(db, order_id, current_user.business_id))


@app.post("/purchase-orders/{order_id}/payments", status_code=201)
def pay_purchase_order(
    order_id: int,
    payload: SupplierPaymentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_manager_or_owner),
) -> dict:
    if payload.method not in {"cash", "mobile_money", "bank", "other"}:
        raise HTTPException(status_code=400, detail="Payment method must be cash, mobile_money, bank, or other")
    order = _get_purchase_order(db, order_id, current_user.business_id, lock=True)
    balance = _purchase_balance(order)
    if payload.amount > balance:
        raise HTTPException(status_code=400, detail="Payment cannot exceed the outstanding order balance")
    db.add(SupplierPayment(purchase_order_id=order.id, user_id=current_user.id, amount=payload.amount,
                           method=payload.method, reference=payload.reference, occurred_at=datetime.now(timezone.utc)))
    db.commit()
    return _serialize_purchase_order(_get_purchase_order(db, order_id, current_user.business_id))


@app.get("/audit-logs")
def get_audit_logs(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_owner),
) -> list[dict]:
    movements = db.execute(
        select(StockMovement, User, Product)
        .join(User, StockMovement.user_id == User.id)
        .join(Product, StockMovement.product_id == Product.id)
        .where(User.business_id == current_user.business_id)
        .order_by(StockMovement.occurred_at.desc())
        .limit(100)
    ).all()

    logs = []
    for m, u, p in movements:
        if m.movement_type == "adjusted":
            if m.quantity_change < 0:
                m.note = f"SHORTAGE: {m.note}" if m.note else "SHORTAGE"
            elif m.quantity_change > 0:
                m.note = f"SURPLUS: {m.note}" if m.note else "SURPLUS"

        logs.append({
            "id": m.id,
            "date": m.occurred_at.astimezone().strftime("%Y-%m-%d %H:%M:%S"),
            "user_email": u.email,
            "product_name": p.name,
            "movement_type": m.movement_type,
            "quantity_change": m.quantity_change,
            "note": m.note,
        })

    return logs


def _serialize(p: Product) -> dict:
    return {
        "id": p.id,
        "business_id": p.business_id,
        "supplier_id": p.supplier_id,
        "name": p.name,
        "sku": p.sku,
        "barcode": p.barcode,
        "category": p.category,
        "unit": p.unit,
        "image_data": p.image_data,
        "description": p.description,
        "selling_price": str(p.selling_price),
        "cost": str(p.cost),
        "reorder_level": p.reorder_level,
        "reorder_quantity": p.reorder_quantity,
        "stock_quantity": p.stock_quantity,
        "archived_at": p.archived_at.isoformat() if p.archived_at else None,
    }


def _get_sale_for_business(db: Session, sale_id: int, business_id: int, lock: bool = False) -> Sale:
    query = select(Sale).join(User, Sale.user_id == User.id).where(
        Sale.id == sale_id, User.business_id == business_id
    ).options(selectinload(Sale.items), selectinload(Sale.payments))
    if lock:
        query = query.with_for_update()
    sale = db.execute(query).scalars().first()
    if sale is None:
        raise HTTPException(status_code=404, detail="Sale not found")
    return sale


def _sale_net_paid(sale: Sale) -> Decimal:
    paid = sum((payment.amount for payment in sale.payments if payment.kind == "payment"), Decimal("0.00"))
    refunded = sum((payment.amount for payment in sale.payments if payment.kind == "refund"), Decimal("0.00"))
    return max(paid - refunded, Decimal("0.00"))


def _sale_total_after_returns(sale: Sale) -> Decimal:
    if sale.status == "cancelled":
        return Decimal("0.00")
    subtotal = sum((item.unit_price * item.quantity for item in sale.items), Decimal("0.00"))
    returned_value = Decimal("0.00")
    for item in sale.items:
        if item.quantity_returned:
            item_value = item.unit_price * item.quantity_returned
            discount_share = (sale.discount_amount / subtotal * item_value) if subtotal else Decimal("0.00")
            returned_value += item_value - discount_share
    return max(sale.total - returned_value, Decimal("0.00")).quantize(Decimal("0.01"))


def _sale_balance_due(sale: Sale) -> Decimal:
    return max(_sale_total_after_returns(sale) - _sale_net_paid(sale), Decimal("0.00")).quantize(Decimal("0.01"))


def _serialize_sale(sale: Sale) -> dict:
    subtotal = sum((item.unit_price * item.quantity for item in sale.items), Decimal("0.00"))
    net_paid = _sale_net_paid(sale)
    balance_due = _sale_balance_due(sale)
    total_after_returns = _sale_total_after_returns(sale)
    if sale.status == "cancelled":
        payment_status = "refunded" if net_paid == 0 else "refund_due"
    elif balance_due == 0:
        payment_status = "paid"
    elif net_paid > 0:
        payment_status = "partial"
    else:
        payment_status = "unpaid"
    return {
        "sale_id": sale.id,
        "occurred_at": sale.occurred_at.isoformat(),
        "status": sale.status,
        "subtotal": str(subtotal),
        "discount_amount": str(sale.discount_amount),
        "total": str(sale.total),
        "total_after_returns": str(total_after_returns),
        "amount_paid": str(net_paid),
        "balance_due": str(balance_due),
        "payment_status": payment_status,
        "items": [{
            "sale_item_id": item.id,
            "product_id": item.product_id,
            "product_name": item.product_name,
            "quantity": item.quantity,
            "quantity_returned": item.quantity_returned,
            "unit": item.unit,
            "unit_price": str(item.unit_price),
            "line_total": str(item.unit_price * item.quantity),
        } for item in sale.items],
        "payments": [{
            "id": payment.id,
            "kind": payment.kind,
            "method": payment.method,
            "amount": str(payment.amount),
            "reference": payment.reference,
            "occurred_at": payment.occurred_at.isoformat(),
        } for payment in sale.payments],
    }


def _get_purchase_order(db: Session, order_id: int, business_id: int, lock: bool = False) -> PurchaseOrder:
    query = select(PurchaseOrder).where(
        PurchaseOrder.id == order_id,
        PurchaseOrder.business_id == business_id,
    ).options(selectinload(PurchaseOrder.items).selectinload(PurchaseOrderItem.product),
              selectinload(PurchaseOrder.payments), selectinload(PurchaseOrder.supplier))
    if lock:
        query = query.with_for_update()
    order = db.execute(query).scalars().first()
    if order is None:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    return order


def _purchase_balance(order: PurchaseOrder) -> Decimal:
    total = sum((item.unit_cost * item.quantity_ordered for item in order.items), Decimal("0.00"))
    paid = sum((payment.amount for payment in order.payments), Decimal("0.00"))
    return max(total - paid, Decimal("0.00")).quantize(Decimal("0.01"))


def _serialize_purchase_order(order: PurchaseOrder) -> dict:
    total = sum((item.unit_cost * item.quantity_ordered for item in order.items), Decimal("0.00"))
    paid = sum((payment.amount for payment in order.payments), Decimal("0.00"))
    return {
        "id": order.id,
        "supplier_id": order.supplier_id,
        "supplier_name": order.supplier.name,
        "status": order.status,
        "note": order.note,
        "ordered_at": order.ordered_at.isoformat(),
        "total": str(total),
        "paid": str(paid),
        "balance_due": str(_purchase_balance(order)),
        "items": [{
            "id": item.id,
            "product_id": item.product_id,
            "product_name": item.product.name,
            "unit": item.product.unit,
            "quantity_ordered": item.quantity_ordered,
            "quantity_received": item.quantity_received,
            "unit_cost": str(item.unit_cost),
            "line_total": str(item.unit_cost * item.quantity_ordered),
        } for item in order.items],
        "payments": [{
            "id": payment.id,
            "amount": str(payment.amount),
            "method": payment.method,
            "reference": payment.reference,
            "occurred_at": payment.occurred_at.isoformat(),
        } for payment in order.payments],
    }
from datetime import date

@app.get("/products/{product_id}/batches")
def get_product_batches(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    # Verify the product belongs to the user's business
    product = db.execute(
        select(Product).where(
            Product.id == product_id,
            Product.business_id == current_user.business_id
        )
    ).scalars().first()
    
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    # Fetch all batches with remaining stock
    batches = db.execute(
        select(Batch)
        .where(Batch.product_id == product_id, Batch.quantity_remaining > 0)
        .order_by(Batch.expiry_date.asc().nulls_last(), Batch.created_at.asc())
    ).scalars().all()

    today = date.today()
    
    return [
        {
            "id": b.id,
            "quantity_remaining": b.quantity_remaining,
            "expiry_date": b.expiry_date.isoformat() if b.expiry_date else None,
            "is_expiring_soon": (
                b.expiry_date is not None and 
                (b.expiry_date - today).days <= 7  # Flag if expiring within 7 days
            )
        }
        for b in batches
    ]
