import asyncio
from contextlib import asynccontextmanager

from pgvector.psycopg import register_vector_async
from psycopg import AsyncConnection

from app.core.config import PROJECT_ROOT, get_settings

INIT_SCRIPT = PROJECT_ROOT / "sql" / "init_pgvector.sql"


@asynccontextmanager
async def vector_connection():
    async with await AsyncConnection.connect(get_settings().database_url) as connection:
        await register_vector_async(connection)
        yield connection


async def init_database() -> None:
    async with await AsyncConnection.connect(get_settings().database_url) as connection:
        await connection.execute(INIT_SCRIPT.read_text(encoding="utf-8"))


if __name__ == "__main__":
    asyncio.run(init_database())
    print("pgvector inicializado")
