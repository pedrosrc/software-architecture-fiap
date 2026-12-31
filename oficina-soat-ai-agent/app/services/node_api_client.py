from urllib.parse import quote

import httpx

from app.core.config import get_settings


async def _request(method: str, path: str, token: str, **options) -> httpx.Response:
    async with httpx.AsyncClient(base_url=get_settings().node_api_url, timeout=10) as client:
        response = await client.request(method, path, headers={"Authorization": f"Bearer {token}"}, **options)
    response.raise_for_status()
    return response


async def create_pending_faq(question: str) -> dict:
    response = await _request("POST", "/faqs", get_settings().node_api_token, json={"question": question})
    return response.json()


async def list_appointments(delegation_token: str) -> list[dict]:
    response = await _request("GET", "/assistant/tools/appointments", delegation_token)
    return response.json()


async def propose_cancellation(delegation_token: str, appointment_id: str, reason: str | None) -> dict:
    path = f"/assistant/tools/appointments/{quote(appointment_id, safe='')}/cancellation"
    response = await _request("POST", path, delegation_token, json={"reason": reason})
    return response.json()
