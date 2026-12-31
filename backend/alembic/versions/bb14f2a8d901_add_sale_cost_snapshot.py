"""add sale cost snapshot

Revision ID: bb14f2a8d901
Revises: a92c4e71d605
Create Date: 2026-12-26 00:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "bb14f2a8d901"
down_revision: Union[str, Sequence[str], None] = "a92c4e71d605"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("sale_items", sa.Column("unit_cost", sa.Numeric(12, 2), server_default="0", nullable=False))
    op.execute(sa.text("UPDATE sale_items SET unit_cost = products.cost FROM products WHERE products.id = sale_items.product_id"))


def downgrade() -> None:
    op.drop_column("sale_items", "unit_cost")
