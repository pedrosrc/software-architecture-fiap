from functools import lru_cache

from google import genai
from google.genai import types

from app.core.config import EMBEDDING_DIMENSIONS, GEMINI_TIMEOUT_MS, get_settings


@lru_cache
def get_genai_client() -> genai.Client:
    return genai.Client(
        api_key=get_settings().google_api_key,
        http_options=types.HttpOptions(timeout=GEMINI_TIMEOUT_MS),
    )


async def embed_question(question: str) -> list[float]:
    return await _embed(question, "RETRIEVAL_QUERY")


async def embed_faq(question: str, answer: str) -> list[float]:
    return await _embed(f"Pergunta: {question}\nResposta: {answer}", "RETRIEVAL_DOCUMENT")


async def _embed(text: str, task_type: str) -> list[float]:
    response = await get_genai_client().aio.models.embed_content(
        model=get_settings().embedding_model,
        contents=text,
        config=types.EmbedContentConfig(
            task_type=task_type,
            output_dimensionality=EMBEDDING_DIMENSIONS,
        ),
    )
    return response.embeddings[0].values
