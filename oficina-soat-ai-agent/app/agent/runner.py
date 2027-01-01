from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types

from app.agent.delegation import delegated_to
from app.agent import pending_questions
from app.agent.support_agent.agent import support_agent

APP_NAME = "oficina_soat_support"
FALLBACK_REPLY = "Desculpe, não consegui gerar uma resposta agora. Tente novamente."


class SupportChat:
    def __init__(self) -> None:
        self.session_service = InMemorySessionService()
        self.runner = Runner(app_name=APP_NAME, agent=support_agent, session_service=self.session_service)

    async def reply(self, user_id: str, session_id: str, message: str, delegation_token: str | None = None) -> str:
        await self._ensure_session(user_id, session_id)
        content = types.Content(role="user", parts=[types.Part(text=message)])
        reply = ""
        session = await self._get_session(user_id, session_id)
        delivery = await pending_questions.deliver_answers(self.session_service, session, support_agent.name)
        with delegated_to(delegation_token):
            async for event in self.runner.run_async(user_id=user_id, session_id=session_id, new_message=content):
                if event.is_final_response() and event.content and event.content.parts:
                    reply = "".join(part.text for part in event.content.parts if part.text and not part.thought)
        return "\n\n".join(part for part in (delivery, reply or FALLBACK_REPLY) if part)

    async def _get_session(self, user_id: str, session_id: str):
        return await self.session_service.get_session(app_name=APP_NAME, user_id=user_id, session_id=session_id)

    async def _ensure_session(self, user_id: str, session_id: str) -> None:
        key = {"app_name": APP_NAME, "user_id": user_id, "session_id": session_id}
        if await self.session_service.get_session(**key) is None:
            await self.session_service.create_session(**key)
