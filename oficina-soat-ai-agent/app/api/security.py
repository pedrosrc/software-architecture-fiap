import secrets

from fastapi import HTTPException, Security, status
from fastapi.security import APIKeyHeader

from app.core.config import get_settings

internal_api_key_header = APIKeyHeader(name="X-Internal-API-Key", auto_error=False)


def require_internal_api_key(api_key: str | None = Security(internal_api_key_header)) -> None:
    expected = get_settings().internal_api_key
    if api_key is None or not secrets.compare_digest(api_key.encode(), expected.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "API Key inválida ou ausente")
