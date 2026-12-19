import uuid
from datetime import datetime
from sqlalchemy import ARRAY, CheckConstraint, DateTime, ForeignKey, LargeBinary, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column
from app.infrastructure.database import Base

class UsuarioModel(Base):
    __tablename__ = "usuarios"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    identidad_externa: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    nombre: Mapped[str | None] = mapped_column(String(100))
    apellido: Mapped[str | None] = mapped_column(String(100))
    celular: Mapped[str | None] = mapped_column(String(30))
    correo: Mapped[str | None] = mapped_column(String(254), unique=True)
    capacidades: Mapped[list[str]] = mapped_column(ARRAY(String(30)), nullable=False, default=list, server_default="{}")
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    actualizado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

class PerfilContractualModel(Base):
    __tablename__ = "perfil_contractual"
    __table_args__ = (CheckConstraint("tipo_documento IS NULL OR tipo_documento IN ('CEDULA', 'PASAPORTE', 'OTRO')", name="perfil_contractual_tipo_documento_check"),)
    usuario_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("usuarios.id", ondelete="RESTRICT"), primary_key=True)
    tipo_documento: Mapped[str | None] = mapped_column(String(20))
    numero_documento_cifrado: Mapped[bytes | None] = mapped_column(LargeBinary)
    pais_emisor: Mapped[str | None] = mapped_column(String(100))
    domicilio: Mapped[str | None] = mapped_column(String(250))
    ciudad: Mapped[str | None] = mapped_column(String(100))
    provincia: Mapped[str | None] = mapped_column(String(100))
    pais: Mapped[str | None] = mapped_column(String(100))
    actualizado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

class ReservaOnboardingModel(Base):
    __tablename__ = 'reserva_onboarding'
    __table_args__ = (
        CheckConstraint("rol IN ('ARRENDADOR','ARRENDATARIO')", name='onboarding_rol_valido'),
        CheckConstraint("estado IN ('PENDIENTE','CONFIRMADO','ERROR_REINTENTABLE')", name='onboarding_estado_valido'),
    )
    identidad_externa: Mapped[str] = mapped_column(String(255), primary_key=True)
    rol: Mapped[str] = mapped_column(String(20), nullable=False)
    estado: Mapped[str] = mapped_column(String(24), nullable=False, server_default='PENDIENTE')
    operacion_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False, unique=True)
    creado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    actualizado_en: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
