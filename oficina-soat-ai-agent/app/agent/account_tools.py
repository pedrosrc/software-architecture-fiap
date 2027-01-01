import logging
from collections.abc import Awaitable, Callable

import httpx

from app.agent.delegation import current_delegation_token
from app.agent.order_presenter import present_budget, present_order
from app.services import node_api_client

logger = logging.getLogger(__name__)

STATUS_LABELS = {
    "REQUESTED": "aguardando confirmação da oficina",
    "CONFIRMED": "confirmado",
    "COMPLETED": "atendido",
    "CANCELLED": "cancelado",
}
ADDRESS_FIELDS = {
    "logradouro": "street",
    "numero": "number",
    "complemento": "complement",
    "bairro": "neighborhood",
    "cidade": "city",
    "estado": "state",
    "cep": "zipCode",
    "pais": "country",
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


async def _propose(call: Callable[[str], Awaitable[dict]]) -> dict:
    async def propose(token: str) -> dict:
        action = await call(token)
        return {"aguardando_confirmacao": True, "resumo": action["summary"]}

    return await _as_client(propose)


def _vehicle_fields(marca: str, modelo: str, ano: int, placa: str, chassi: str) -> dict:
    fields = {"make": marca, "model": modelo, "year": ano, "licensePlate": placa, "vin": chassi}
    cleaned = {name: value.strip() if isinstance(value, str) else value for name, value in fields.items()}
    return {name: value for name, value in cleaned.items() if value}


async def cancelar_agendamento(agendamento_id: str, motivo: str = "") -> dict:
    """Prepara o cancelamento de um agendamento do cliente. Não cancela: o cliente confirma por um botão.

    Args:
        agendamento_id: o "id" retornado por listar_meus_agendamentos.
        motivo: o motivo, apenas se o cliente tiver informado.

    Returns:
        "aguardando_confirmacao" e "resumo" quando o botão foi exibido; "erro" caso contrário.
    """
    return await _propose(
        lambda token: node_api_client.propose_cancellation(token, agendamento_id, motivo.strip() or None)
    )


async def listar_meus_veiculos() -> dict:
    """Lista os veículos do cliente conectado.

    Returns:
        "veiculos" traz a lista; "erro" explica por que não foi possível consultar.
    """

    async def call(token: str) -> dict:
        vehicles = await node_api_client.list_vehicles(token)
        return {
            "veiculos": [
                {
                    "id": vehicle["id"],
                    "marca": vehicle["make"],
                    "modelo": vehicle["model"],
                    "ano": vehicle["year"],
                    "placa": vehicle["licensePlate"],
                    "chassi": vehicle["vin"],
                }
                for vehicle in vehicles
            ]
        }

    return await _as_client(call)


async def cadastrar_veiculo(marca: str, modelo: str, ano: int, placa: str, chassi: str) -> dict:
    """Prepara o cadastro de um veículo do cliente. Não cadastra: o cliente confirma por um botão.

    Args:
        marca: fabricante informado pelo cliente.
        modelo: modelo informado pelo cliente.
        ano: ano do veículo.
        placa: placa informada pelo cliente.
        chassi: chassi (VIN) informado pelo cliente.

    Returns:
        "aguardando_confirmacao" e "resumo" quando o botão foi exibido; "erro" caso contrário.
    """
    vehicle = _vehicle_fields(marca, modelo, ano, placa, chassi)
    return await _propose(lambda token: node_api_client.propose_vehicle(token, vehicle))


async def alterar_veiculo(
    veiculo_id: str, marca: str = "", modelo: str = "", ano: int = 0, placa: str = "", chassi: str = ""
) -> dict:
    """Prepara a alteração de um veículo do cliente. Não altera: o cliente confirma por um botão.

    Args:
        veiculo_id: o "id" retornado por listar_meus_veiculos.
        marca: nova marca, apenas se for mudar.
        modelo: novo modelo, apenas se for mudar.
        ano: novo ano, apenas se for mudar.
        placa: nova placa, apenas se for mudar.
        chassi: novo chassi, apenas se for mudar.

    Returns:
        "aguardando_confirmacao" e "resumo" quando o botão foi exibido; "erro" caso contrário.
    """
    changes = _vehicle_fields(marca, modelo, ano, placa, chassi)
    return await _propose(lambda token: node_api_client.propose_vehicle_change(token, veiculo_id, changes))


async def excluir_veiculo(veiculo_id: str) -> dict:
    """Prepara a exclusão de um veículo do cliente. Não exclui: o cliente confirma por um botão.

    Args:
        veiculo_id: o "id" retornado por listar_meus_veiculos.

    Returns:
        "aguardando_confirmacao" e "resumo" quando o botão foi exibido; "erro" caso contrário.
    """
    return await _propose(lambda token: node_api_client.propose_vehicle_removal(token, veiculo_id))


async def listar_minhas_ordens() -> dict:
    """Lista as ordens de serviço do cliente conectado, com situação, serviços e orçamento.

    Returns:
        "ordens" traz a lista, com as em andamento primeiro; "erro" explica por que não foi possível consultar.
    """

    async def call(token: str) -> dict:
        return {"ordens": [present_order(order) for order in await node_api_client.list_orders(token)]}

    return await _as_client(call)


async def detalhar_ordem(ordem_id: str) -> dict:
    """Mostra uma ordem de serviço do cliente, incluindo as etapas por que ela passou.

    Args:
        ordem_id: o "id" retornado por listar_minhas_ordens.

    Returns:
        "ordem" traz os dados; "erro" explica por que não foi possível consultar.
    """

    async def call(token: str) -> dict:
        return {"ordem": present_order(await node_api_client.get_order(token, ordem_id))}

    return await _as_client(call)


async def listar_meus_orcamentos() -> dict:
    """Lista os orçamentos do cliente conectado, com veículos, serviços, total e situação.

    Returns:
        "orcamentos" traz a lista; "pode_decidir_agora" indica os que aguardam a decisão do cliente.
    """

    async def call(token: str) -> dict:
        return {"orcamentos": [present_budget(budget) for budget in await node_api_client.list_budgets(token)]}

    return await _as_client(call)


async def aprovar_orcamento(orcamento_id: str) -> dict:
    """Prepara a aprovação de um orçamento. Não aprova: o cliente confirma por um botão.

    Args:
        orcamento_id: o "id" retornado por listar_meus_orcamentos.

    Returns:
        "aguardando_confirmacao" e "resumo" quando o botão foi exibido; "erro" caso contrário.
    """
    return await _propose(lambda token: node_api_client.propose_budget_approval(token, orcamento_id))


async def recusar_orcamento(orcamento_id: str, motivo: str = "") -> dict:
    """Prepara a recusa de um orçamento, que cancela os serviços. Não recusa: o cliente confirma por um botão.

    Args:
        orcamento_id: o "id" retornado por listar_meus_orcamentos.
        motivo: o motivo, apenas se o cliente tiver informado.

    Returns:
        "aguardando_confirmacao" e "resumo" quando o botão foi exibido; "erro" caso contrário.
    """
    return await _propose(
        lambda token: node_api_client.propose_budget_refusal(token, orcamento_id, motivo.strip() or None)
    )


async def consultar_meus_dados() -> dict:
    """Mostra o cadastro do cliente conectado: nome, e-mail, telefone, documento mascarado e endereço.

    Returns:
        "dados" traz o cadastro; "erro" explica por que não foi possível consultar.
    """

    async def call(token: str) -> dict:
        profile = await node_api_client.get_profile(token)
        address = profile["address"]
        return {
            "dados": {
                "nome": profile["name"],
                "email": profile["email"],
                "telefone": profile["phone"],
                "documento": f"{profile['documentType']} {profile['document']}",
                "endereco": address and {label: address.get(field) for label, field in ADDRESS_FIELDS.items()},
            }
        }

    return await _as_client(call)


async def alterar_meus_dados(
    nome: str = "",
    telefone: str = "",
    logradouro: str = "",
    numero: str = "",
    complemento: str = "",
    bairro: str = "",
    cidade: str = "",
    estado: str = "",
    cep: str = "",
    pais: str = "",
) -> dict:
    """Prepara a alteração de nome, telefone ou endereço. Não altera: o cliente confirma por um botão.

    Args:
        nome: novo nome, apenas se for mudar.
        telefone: novo telefone com DDD, apenas se for mudar.
        logradouro: rua ou avenida, apenas se for mudar.
        numero: número, apenas se for mudar.
        complemento: complemento, apenas se for mudar.
        bairro: bairro, apenas se for mudar.
        cidade: cidade, apenas se for mudar.
        estado: sigla do estado, apenas se for mudar.
        cep: CEP, apenas se for mudar.
        pais: país, apenas se for mudar.

    Returns:
        "aguardando_confirmacao" e "resumo" quando o botão foi exibido; "erro" caso contrário.
    """
    informed = dict(zip(ADDRESS_FIELDS, (logradouro, numero, complemento, bairro, cidade, estado, cep, pais)))
    address = {ADDRESS_FIELDS[label]: value.strip() for label, value in informed.items() if value.strip()}
    changes = {name: value.strip() for name, value in (("name", nome), ("phone", telefone)) if value.strip()}
    if address:
        changes["address"] = address
    return await _propose(lambda token: node_api_client.propose_profile_change(token, changes))


async def solicitar_troca_de_email(novo_email: str) -> dict:
    """Prepara a troca do e-mail da conta. O cliente digita a senha junto ao botão e confirma pelo novo e-mail.

    Args:
        novo_email: o novo endereço informado pelo cliente.

    Returns:
        "aguardando_confirmacao" e "resumo" quando o botão foi exibido; "erro" caso contrário.
    """
    return await _propose(lambda token: node_api_client.propose_email_change(token, novo_email.strip()))

