import asyncio

from google.adk.events import Event, EventActions
from google.adk.sessions import InMemorySessionService

from app.agent import pending_questions
from app.services import answer_judge, embeddings, faq_vector_repository

KEY = {"app_name": "app", "user_id": "u1", "session_id": "s1"}


def use_index(monkeypatch, answers_by_id=None, similar=(), chosen=None):
    async def find_by_ids(faq_ids):
        answers = answers_by_id or {}
        return [{"faq_id": faq_id, "answer": answers[faq_id]} for faq_id in faq_ids if faq_id in answers]

    async def embed_question(question):
        return [0.0]

    async def search_similar(vector, max_distance):
        return [{"question": "Qual o horário?", "answer": answer} for answer in similar]

    async def pick_answer(question, faqs):
        return chosen

    monkeypatch.setattr(faq_vector_repository, "find_by_ids", find_by_ids)
    monkeypatch.setattr(faq_vector_repository, "search_similar", search_similar)
    monkeypatch.setattr(embeddings, "embed_question", embed_question)
    monkeypatch.setattr(answer_judge, "pick_answer", pick_answer)


async def deliver_twice(pending):
    service = InMemorySessionService()
    session = await service.create_session(**KEY)
    await service.append_event(
        session, Event(author="agent", actions=EventActions(state_delta={"duvidas_pendentes": pending}))
    )
    deliveries = []
    for _ in range(2):
        session = await service.get_session(**KEY)
        deliveries.append(await pending_questions.deliver_answers(service, session, "agent"))
    return deliveries, (await service.get_session(**KEY)).state["duvidas_pendentes"]


def test_team_answer_is_delivered_only_once(monkeypatch):
    use_index(monkeypatch, answers_by_id={"faq-1": "Somente carros."})

    deliveries, pending = asyncio.run(deliver_twice({"faq-1": "Atendem motos?", "faq-2": "Fazem pintura?"}))

    assert "Atendem motos?" in deliveries[0]
    assert "Somente carros." in deliveries[0]
    assert deliveries[1] == ""
    assert pending == {"faq-2": "Fazem pintura?"}


def test_another_faq_that_answers_the_question_is_delivered(monkeypatch):
    use_index(monkeypatch, similar=["Fechada aos sábados."], chosen="Fechada aos sábados.")

    deliveries, pending = asyncio.run(deliver_twice({"faq-1": "Abre no sábado?"}))

    assert "Fechada aos sábados." in deliveries[0]
    assert pending == {}


def test_question_stays_pending_while_no_faq_answers_it(monkeypatch):
    use_index(monkeypatch, similar=["Das 8h às 18h."], chosen=None)

    deliveries, pending = asyncio.run(deliver_twice({"faq-1": "Abre no sábado?"}))

    assert deliveries == ["", ""]
    assert pending == {"faq-1": "Abre no sábado?"}
