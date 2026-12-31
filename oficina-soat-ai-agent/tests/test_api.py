import pytest
from fastapi.testclient import TestClient
from google.genai.errors import ServerError

from app.main import app

client = TestClient(app)


def test_health_is_public():
    assert client.get("/health").json() == {"status": "ok"}


@pytest.mark.parametrize("headers", [{}, {"X-Internal-API-Key": "wrong"}])
@pytest.mark.parametrize(
    "method, path",
    [("POST", "/api/chat"), ("POST", "/api/faq/index"), ("DELETE", "/api/faq/index/abc")],
)
def test_internal_routes_reject_requests_without_valid_key(method, path, headers):
    assert client.request(method, path, headers=headers).status_code == 401


def test_gemini_failure_is_reported_as_service_unavailable():
    class UnavailableChat:
        async def reply(self, *arguments):
            raise ServerError(503, {"error": {"message": "high demand"}})

    app.state.support_chat = UnavailableChat()

    response = client.post(
        "/api/chat",
        headers={"X-Internal-API-Key": "test-internal-key"},
        json={"session_id": "s", "user_id": "u", "message": "oi"},
    )

    assert response.status_code == 503


def test_chat_forwards_the_delegated_token_to_the_agent():
    class RecordingChat:
        async def reply(self, *arguments):
            self.arguments = arguments
            return "ok"

    app.state.support_chat = chat = RecordingChat()

    response = client.post(
        "/api/chat",
        headers={"X-Internal-API-Key": "test-internal-key"},
        json={"session_id": "s", "user_id": "u", "message": "oi", "delegation_token": "t"},
    )

    assert response.json() == {"reply": "ok"}
    assert chat.arguments == ("u", "s", "oi", "t")
