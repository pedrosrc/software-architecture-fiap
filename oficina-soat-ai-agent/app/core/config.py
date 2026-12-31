from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic import Field
from pydantic_settings import BaseSettings

PROJECT_ROOT = Path(__file__).resolve().parents[2]
EMBEDDING_DIMENSIONS = 768
GEMINI_TIMEOUT_MS = 30_000
CHAT_TIMEOUT_SECONDS = 90

load_dotenv(PROJECT_ROOT / ".env")


class Settings(BaseSettings):
    google_api_key: str = Field(min_length=1)
    database_url: str = Field(min_length=1)
    node_api_url: str = "http://localhost:3000"
    node_api_token: str = ""
    internal_api_key: str = Field(min_length=1)
    agent_model: str = "gemini-3.8-flash"
    embedding_model: str = "gemini-embedding-001"
    faq_max_distance: float = 0.35


@lru_cache
def get_settings() -> Settings:
    return Settings()
