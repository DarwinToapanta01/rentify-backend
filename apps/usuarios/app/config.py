from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://rentify_users:rentify_users_dev@localhost:5434/rentify_users"
    internal_identity_secret: str
    identity_uuid_namespace: str
    internal_identity_max_age_ms: int = 60_000
    contract_service_secret: str | None = None
    contractual_profile_key: str | None = None
    auth0_domain: str | None = None
    auth0_management_client_id: str | None = None
    auth0_management_client_secret: str | None = None
    auth0_role_arrendador_id: str | None = None
    auth0_role_arrendatario_id: str | None = None
    model_config = SettingsConfigDict(env_file=None, extra="ignore")
