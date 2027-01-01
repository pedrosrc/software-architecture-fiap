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


async def _propose(delegation_token: str, path: str, payload: dict | None = None) -> dict:
    response = await _request("POST", f"/assistant/tools/{path}", delegation_token, json=payload or {})
    return response.json()


async def propose_cancellation(delegation_token: str, appointment_id: str, reason: str | None) -> dict:
    path = f"appointments/{quote(appointment_id, safe='')}/cancellation"
    return await _propose(delegation_token, path, {"reason": reason})


async def list_vehicles(delegation_token: str) -> list[dict]:
    response = await _request("GET", "/assistant/tools/vehicles", delegation_token)
    return response.json()


async def propose_vehicle(delegation_token: str, vehicle: dict) -> dict:
    return await _propose(delegation_token, "vehicles", vehicle)


async def propose_vehicle_change(delegation_token: str, vehicle_id: str, changes: dict) -> dict:
    return await _propose(delegation_token, f"vehicles/{quote(vehicle_id, safe='')}/changes", changes)


async def propose_vehicle_removal(delegation_token: str, vehicle_id: str) -> dict:
    return await _propose(delegation_token, f"vehicles/{quote(vehicle_id, safe='')}/removal")


async def list_orders(delegation_token: str) -> list[dict]:
    response = await _request("GET", "/assistant/tools/orders", delegation_token)
    return response.json()


async def get_order(delegation_token: str, order_id: str) -> dict:
    response = await _request("GET", f"/assistant/tools/orders/{quote(order_id, safe='')}", delegation_token)
    return response.json()


async def list_budgets(delegation_token: str) -> list[dict]:
    response = await _request("GET", "/assistant/tools/budgets", delegation_token)
    return response.json()


async def propose_budget_approval(delegation_token: str, budget_id: str) -> dict:
    return await _propose(delegation_token, f"budgets/{quote(budget_id, safe='')}/approval")


async def propose_budget_refusal(delegation_token: str, budget_id: str, reason: str | None) -> dict:
    return await _propose(delegation_token, f"budgets/{quote(budget_id, safe='')}/refusal", {"reason": reason})


async def get_profile(delegation_token: str) -> dict:
    response = await _request("GET", "/assistant/tools/profile", delegation_token)
    return response.json()


async def propose_profile_change(delegation_token: str, changes: dict) -> dict:
    return await _propose(delegation_token, "profile/changes", changes)


async def propose_email_change(delegation_token: str, email: str) -> dict:
    return await _propose(delegation_token, "profile/email", {"email": email})
