"""add POS payments and returns

Revision ID: f3a9c7d21e84
Revises: d4e7a291bc30
Create Date: 2026-12-26 00:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f3a9c7d21e84"
down_revision: Union[str, Sequence[str], None] = ("d4e7a291bc30", "1e3b757119a3")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("sales", sa.Column("discount_amount", sa.Numeric(12, 2), server_default="0", nullable=False))
    op.add_column("sales", sa.Column("status", sa.String(length=20), server_default="completed", nullable=False))
    op.add_column("sale_items", sa.Column("quantity_returned", sa.Integer(), server_default="0", nullable=False))
    op.add_column("sale_items", sa.Column("product_name", sa.String(length=200), server_default="", nullable=False))
    op.add_column("sale_items", sa.Column("unit", sa.String(length=32), server_default="piece", nullable=False))
    op.execute(sa.text("UPDATE sale_items SET product_name = (SELECT name FROM products WHERE products.id = sale_items.product_id)"))
    op.create_table(
        "payments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("sale_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("method", sa.String(length=24), nullable=False),
        sa.Column("kind", sa.String(length=16), server_default="payment", nullable=False),
        sa.Column("reference", sa.String(length=120), nullable=True),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["sale_id"], ["sales.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_payments_sale_id", "payments", ["sale_id"], unique=False)
    op.create_index("ix_payments_user_id", "payments", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_payments_user_id", table_name="payments")
    op.drop_index("ix_payments_sale_id", table_name="payments")
    op.drop_table("payments")
    op.drop_column("sale_items", "unit")
    op.drop_column("sale_items", "product_name")
    op.drop_column("sale_items", "quantity_returned")
    op.drop_column("sales", "status")
    op.drop_column("sales", "discount_amount")
