"""Crear perfil contractual independiente sin alterar usuarios existentes.

Revision ID: 20261219010000
Revises: 20261215183000
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "20261219010000"
down_revision = "20261215183000"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "perfil_contractual",
        sa.Column("usuario_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("usuarios.id", ondelete="RESTRICT"), primary_key=True),
        sa.Column("tipo_documento", sa.String(20)),
        sa.Column("numero_documento_cifrado", sa.LargeBinary()),
        sa.Column("pais_emisor", sa.String(100)),
        sa.Column("domicilio", sa.String(250)),
        sa.Column("ciudad", sa.String(100)),
        sa.Column("provincia", sa.String(100)),
        sa.Column("pais", sa.String(100)),
        sa.Column("actualizado_en", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("tipo_documento IS NULL OR tipo_documento IN ('CEDULA', 'PASAPORTE', 'OTRO')", name="perfil_contractual_tipo_documento_check"),
    )


def downgrade():
    op.drop_table("perfil_contractual")
