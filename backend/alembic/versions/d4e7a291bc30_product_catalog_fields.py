"""add product catalog fields

Revision ID: d4e7a291bc30
Revises: c8cbc4d1efdd
Create Date: 2026-12-26 00:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d4e7a291bc30"
down_revision: Union[str, Sequence[str], None] = "c8cbc4d1efdd"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("products", sa.Column("barcode", sa.String(length=128), nullable=True))
    op.add_column("products", sa.Column("category", sa.String(length=120), nullable=True))
    op.add_column("products", sa.Column("unit", sa.String(length=32), server_default="piece", nullable=False))
    op.add_column("products", sa.Column("image_data", sa.Text(), nullable=True))
    op.create_index("ix_products_category", "products", ["category"], unique=False)
    op.create_unique_constraint("uq_products_business_barcode", "products", ["business_id", "barcode"])


def downgrade() -> None:
    op.drop_constraint("uq_products_business_barcode", "products", type_="unique")
    op.drop_index("ix_products_category", table_name="products")
    op.drop_column("products", "image_data")
    op.drop_column("products", "unit")
    op.drop_column("products", "category")
    op.drop_column("products", "barcode")
