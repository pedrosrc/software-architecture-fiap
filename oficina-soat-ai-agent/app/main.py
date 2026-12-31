import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from google.genai.errors import APIError
from httpx import TimeoutException

from app.agent.runner import SupportChat
from app.api.routes import internal_router, public_router
from app.core.database import init_database

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_database()
    app.state.support_chat = SupportChat()
    yield


app = FastAPI(title="Assistente de Suporte da Oficina", lifespan=lifespan)


@app.exception_handler(APIError)
@app.exception_handler(TimeoutException)
@app.exception_handler(TimeoutError)
async def gemini_unavailable(request: Request, error: Exception) -> JSONResponse:
    logger.error("Falha na Gemini API: %r", error)
    return JSONResponse({"detail": "Serviço de IA indisponível, tente novamente."}, status_code=503)


app.include_router(public_router)
app.include_router(internal_router)
