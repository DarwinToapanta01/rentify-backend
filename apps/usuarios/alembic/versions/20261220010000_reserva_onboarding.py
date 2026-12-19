"""Reserva persistente de selección inicial de rol.

Revision ID: 20261220010000
Revises: 20261219010000
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '20261220010000'
down_revision = '20261219010000'
branch_labels = None
depends_on = None

def upgrade():
    op.create_table('reserva_onboarding',
        sa.Column('identidad_externa', sa.String(255), primary_key=True),
        sa.Column('rol', sa.String(20), nullable=False),
        sa.Column('estado', sa.String(24), nullable=False, server_default='PENDIENTE'),
        sa.Column('operacion_id', postgresql.UUID(as_uuid=True), nullable=False, unique=True),
        sa.Column('creado_en', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column('actualizado_en', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("rol IN ('ARRENDADOR','ARRENDATARIO')", name='onboarding_rol_valido'),
        sa.CheckConstraint("estado IN ('PENDIENTE','CONFIRMADO','ERROR_REINTENTABLE')", name='onboarding_estado_valido'))

def downgrade():
    op.drop_table('reserva_onboarding')
