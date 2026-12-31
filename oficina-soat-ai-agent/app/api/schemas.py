from typing import Annotated

from pydantic import BaseModel, StringConstraints

NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class ChatRequest(BaseModel):
    session_id: NonBlank
    user_id: NonBlank
    message: NonBlank
    delegation_token: NonBlank | None = None


class ChatResponse(BaseModel):
    reply: str


class FaqIndexRequest(BaseModel):
    faq_id: NonBlank
    question: NonBlank
    answer: NonBlank


class FaqIndexResponse(BaseModel):
    faq_id: str
