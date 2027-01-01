import asyncio
from types import SimpleNamespace

import httpx

from app.agent import tools
from app.services import node_api_client


def use_node_response(monkeypatch, status_code):
    requests = []

    def handle(request):
        requests.append(request)
        return httpx.Response(status_code, json={"id": "faq-1"})

    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        node_api_client.httpx,
        "AsyncClient",
        lambda **options: real_client(transport=httpx.MockTransport(handle), **options),
    )
    return requests


def test_pending_question_is_posted_without_answer(monkeypatch):
    requests = use_node_response(monkeypatch, 201)
    context = SimpleNamespace(state={})

    result = asyncio.run(tools.registrar_duvida_pendente("Vocês consertam moto?", context))

    assert result == {"registrada": True}
    assert str(requests[0].url) == "http://node.test/faqs"
    assert requests[0].headers["Authorization"] == "Bearer test-token"
    assert requests[0].content.decode() == '{"question":"Vocês consertam moto?"}'
    assert context.state == {"duvidas_pendentes": {"faq-1": "Vocês consertam moto?"}}


def test_pending_question_reports_failure_when_node_rejects_token(monkeypatch):
    use_node_response(monkeypatch, 401)
    context = SimpleNamespace(state={})

    result = asyncio.run(tools.registrar_duvida_pendente("Vocês consertam moto?", context))

    assert result["registrada"] is False
    assert context.state == {}
