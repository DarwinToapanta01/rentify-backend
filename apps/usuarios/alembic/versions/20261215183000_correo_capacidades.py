"""correo verificado y capacidades de usuarios

Revision ID: 20261215183000
Revises: 20261215020000
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "20261215183000"
down_revision = "20261215020000"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("usuarios", sa.Column("correo", sa.String(length=254), nullable=True))
    op.add_column("usuarios", sa.Column("capacidades", postgresql.ARRAY(sa.String(length=30)), server_default="{}", nullable=False))
    op.create_unique_constraint("uq_usuarios_correo", "usuarios", ["correo"])

def downgrade():
    op.drop_constraint("uq_usuarios_correo", "usuarios", type_="unique")
    op.drop_column("usuarios", "capacidades")
    op.drop_column("usuarios", "correo")
