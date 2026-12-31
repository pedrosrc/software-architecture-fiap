import httpx

from app.core.config import get_settings


async def create_pending_faq(question: str) -> dict:
    settings = get_settings()
    async with httpx.AsyncClient(base_url=settings.node_api_url, timeout=10) as client:
        response = await client.post(
            "/faqs",
            json={"question": question},
            headers={"Authorization": f"Bearer {settings.node_api_token}"},
        )
        response.raise_for_status()
        return response.json()
