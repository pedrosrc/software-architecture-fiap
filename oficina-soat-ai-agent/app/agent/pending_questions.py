import json
import logging

import httpx
import psycopg
from google.adk.events import Event, EventActions
from google.genai import types
from google.genai.errors import APIError

from app.core.config import get_settings
from app.services import answer_judge, embeddings, faq_vector_repository

STATE_KEY = "duvidas_pendentes"

logger = logging.getLogger(__name__)


def remember(state, faq_id: str, question: str) -> None:
    state[STATE_KEY] = {**state.get(STATE_KEY, {}), faq_id: question}


async def _find_in_similar_faqs(question: str) -> str | None:
    vector = await embeddings.embed_question(question)
    matches = await faq_vector_repository.search_similar(vector, get_settings().faq_max_distance)
    if not matches:
        return None
    return await answer_judge.pick_answer(question, matches)


async def _find_answers(pending: dict[str, str]) -> dict[str, str]:
    answers = {}
    try:
        exact = await faq_vector_repository.find_by_ids(list(pending))
        answers = {faq["faq_id"]: faq["answer"] for faq in exact}
        for faq_id, question in pending.items():
            if faq_id not in answers and (answer := await _find_in_similar_faqs(question)):
                answers[faq_id] = answer
    except (psycopg.Error, APIError, httpx.HTTPError, json.JSONDecodeError):
        logger.exception("Falha ao procurar respostas das dúvidas registradas")
    return answers


async def deliver_answers(session_service, session, author: str) -> str:
    pending = session.state.get(STATE_KEY, {})
    if not pending:
        return ""
    answers = await _find_answers(pending)
    if not answers:
        return ""

    text = "\n\n".join(
        f"Já temos resposta para a sua dúvida “{pending[faq_id]}”: {answer}" for faq_id, answer in answers.items()
    )
    still_pending = {faq_id: question for faq_id, question in pending.items() if faq_id not in answers}
    await session_service.append_event(
        session,
        Event(
            author=author,
            content=types.Content(role="model", parts=[types.Part(text=text)]),
            actions=EventActions(state_delta={STATE_KEY: still_pending}),
        ),
    )
    return text
