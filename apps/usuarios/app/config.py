from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://rentify_users:rentify_users_dev@localhost:5434/rentify_users"
    internal_identity_secret: str
    identity_uuid_namespace: str
    internal_identity_max_age_ms: int = 60_000
    model_config = SettingsConfigDict(env_file=None, extra="ignore")
