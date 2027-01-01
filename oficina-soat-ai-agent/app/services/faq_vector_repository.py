from pgvector import Vector
from psycopg.rows import dict_row

from app.core.database import vector_connection


async def upsert(faq_id: str, question: str, answer: str, embedding: list[float]) -> None:
    async with vector_connection() as connection:
        await connection.execute(
            """
            INSERT INTO faq_embeddings (faq_id, question, answer, embedding)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (faq_id) DO UPDATE SET
                question = EXCLUDED.question,
                answer = EXCLUDED.answer,
                embedding = EXCLUDED.embedding,
                updated_at = NOW()
            """,
            (faq_id, question, answer, Vector(embedding)),
        )


async def delete(faq_id: str) -> bool:
    async with vector_connection() as connection:
        cursor = await connection.execute("DELETE FROM faq_embeddings WHERE faq_id = %s", (faq_id,))
        return cursor.rowcount > 0


async def find_by_ids(faq_ids: list[str]) -> list[dict]:
    async with vector_connection() as connection:
        async with connection.cursor(row_factory=dict_row) as cursor:
            await cursor.execute("SELECT faq_id, answer FROM faq_embeddings WHERE faq_id = ANY(%s)", (faq_ids,))
            return await cursor.fetchall()


async def search_similar(embedding: list[float], max_distance: float, limit: int = 3) -> list[dict]:
    async with vector_connection() as connection:
        async with connection.cursor(row_factory=dict_row) as cursor:
            await cursor.execute(
                """
                SELECT faq_id, question, answer, distance
                FROM (
                    SELECT faq_id, question, answer, embedding <=> %s AS distance
                    FROM faq_embeddings
                    ORDER BY distance
                    LIMIT %s
                ) AS nearest
                WHERE distance < %s
                ORDER BY distance
                """,
                (Vector(embedding), limit, max_distance),
            )
            return await cursor.fetchall()
