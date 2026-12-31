import asyncio

import httpx
from google.adk.models import BaseLlm, LlmResponse
from google.genai import types

from app.agent.runner import SupportChat
from app.services import node_api_client


class ScriptedModel(BaseLlm):
    async def generate_content_async(self, llm_request, stream=False):
        last = llm_request.contents[-1].parts[0]
        if last.function_response:
            part = types.Part(text=last.function_response.response["agendamentos"][0]["quando"])
        else:
            part = types.Part(function_call=types.FunctionCall(name="listar_meus_agendamentos", args={}))
        assert "token-" not in str(llm_request.contents)
        yield LlmResponse(content=types.Content(role="model", parts=[part]))


def test_each_turn_calls_the_tools_with_its_own_delegated_token(monkeypatch):
    def handle(request):
        owner = request.headers["Authorization"].removeprefix("Bearer token-")
        appointment = {
            "id": owner,
            "when": f"horário de {owner}",
            "status": "CONFIRMED",
            "vehicle": {"make": "Fiat", "model": "Uno", "licensePlate": "ABC1D23"},
            "services": [],
        }
        return httpx.Response(200, json=[appointment])

    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        node_api_client.httpx,
        "AsyncClient",
        lambda **options: real_client(transport=httpx.MockTransport(handle), **options),
    )
    chat = SupportChat()
    chat.runner.agent = chat.runner.agent.model_copy(update={"model": ScriptedModel(model="scripted")})

    async def both():
        return await asyncio.gather(
            chat.reply("ana", "s1", "quando é?", "token-ana"),
            chat.reply("bia", "s2", "quando é?", "token-bia"),
        )

    assert asyncio.run(both()) == ["horário de ana", "horário de bia"]
