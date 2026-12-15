import os
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

class Base(DeclarativeBase): pass

def crear_sesiones(url: str | None = None):
    engine = create_engine(url or os.environ["DATABASE_URL"], pool_pre_ping=True)
    return engine, sessionmaker(engine, expire_on_commit=False)
