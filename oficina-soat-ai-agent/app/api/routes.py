import asyncio

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.api.schemas import ChatRequest, ChatResponse, FaqIndexRequest, FaqIndexResponse
from app.api.security import require_internal_api_key
from app.core.config import CHAT_TIMEOUT_SECONDS
from app.services import embeddings, faq_vector_repository

public_router = APIRouter()
internal_router = APIRouter(prefix="/api", dependencies=[Depends(require_internal_api_key)])


@public_router.get("/health")
def health() -> dict:
    return {"status": "ok"}


@internal_router.post("/chat")
async def chat(body: ChatRequest, request: Request) -> ChatResponse:
    async with asyncio.timeout(CHAT_TIMEOUT_SECONDS):
        reply = await request.app.state.support_chat.reply(
            body.user_id, body.session_id, body.message, body.delegation_token
        )
    return ChatResponse(reply=reply)


@internal_router.post("/faq/index")
async def index_faq(body: FaqIndexRequest) -> FaqIndexResponse:
    embedding = await embeddings.embed_faq(body.question, body.answer)
    await faq_vector_repository.upsert(body.faq_id, body.question, body.answer, embedding)
    return FaqIndexResponse(faq_id=body.faq_id)


@internal_router.delete("/faq/index/{faq_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_faq(faq_id: str) -> Response:
    if not await faq_vector_repository.delete(faq_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "FAQ não indexada")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
