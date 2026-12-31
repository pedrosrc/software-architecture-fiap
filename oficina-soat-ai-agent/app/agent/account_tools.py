import logging
from collections.abc import Awaitable, Callable

import httpx

from app.agent.delegation import current_delegation_token
from app.services import node_api_client

logger = logging.getLogger(__name__)

STATUS_LABELS = {
    "REQUESTED": "aguardando confirmação da oficina",
    "CONFIRMED": "confirmado",
    "COMPLETED": "atendido",
    "CANCELLED": "cancelado",
}
NOT_SIGNED_IN = "Os dados da conta só estão disponíveis no chat do portal, com o cliente conectado."
UNAVAILABLE = "Não foi possível consultar o sistema da oficina agora."


def _refusal(error: httpx.HTTPStatusError) -> str:
    if error.response.status_code not in (400, 404, 409):
        return UNAVAILABLE
    messages = error.response.json().get("error") or [UNAVAILABLE]
    return " ".join(messages)


async def _as_client(call: Callable[[str], Awaitable[dict]]) -> dict:
    token = current_delegation_token()
    if token is None:
        return {"erro": NOT_SIGNED_IN}
    try:
        return await call(token)
    except httpx.HTTPStatusError as error:
        logger.warning("O monolito recusou a ferramenta: %s", error.response.status_code)
        return {"erro": _refusal(error)}
    except httpx.HTTPError:
        logger.exception("Falha ao chamar o monolito")
        return {"erro": UNAVAILABLE}


async def listar_meus_agendamentos() -> dict:
    """Lista os agendamentos do cliente conectado, com data, situação, veículo e serviços.

    Returns:
        "agendamentos" traz a lista; "erro" explica por que não foi possível consultar.
    """

    async def call(token: str) -> dict:
        appointments = await node_api_client.list_appointments(token)
        return {
            "agendamentos": [
                {
                    "id": appointment["id"],
                    "quando": appointment["when"],
                    "situacao": STATUS_LABELS.get(appointment["status"], appointment["status"]),
                    "veiculo": "{make} {model}, placa {licensePlate}".format(**appointment["vehicle"]),
                    "servicos": appointment["services"],
                }
                for appointment in appointments
            ]
        }

    return await _as_client(call)


async def cancelar_agendamento(agendamento_id: str, motivo: str = "") -> dict:
    """Prepara o cancelamento de um agendamento do cliente. Não cancela: o cliente confirma por um botão.

    Args:
        agendamento_id: o "id" retornado por listar_meus_agendamentos.
        motivo: o motivo, apenas se o cliente tiver informado.

    Returns:
        "aguardando_confirmacao" e "resumo" quando o botão foi exibido; "erro" caso contrário.
    """

    async def call(token: str) -> dict:
        action = await node_api_client.propose_cancellation(token, agendamento_id, motivo.strip() or None)
        return {"aguardando_confirmacao": True, "resumo": action["summary"]}

    return await _as_client(call)
