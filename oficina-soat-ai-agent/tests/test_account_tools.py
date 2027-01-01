import asyncio
import json

import httpx
import pytest

from app.agent import account_tools
from app.agent.delegation import current_delegation_token, delegated_to
from app.agent.support_agent.agent import support_agent
from app.services import node_api_client

APPOINTMENT = {
    "id": "a1",
    "when": "segunda-feira, 05/01/2027, 09:00",
    "status": "REQUESTED",
    "vehicle": {"make": "Fiat", "model": "Uno", "licensePlate": "ABC1D23"},
    "services": ["Troca de óleo"],
}


def use_node(monkeypatch, status_code=200, body=None):
    requests = []

    def handle(request):
        requests.append(request)
        return httpx.Response(status_code, json=body)

    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        node_api_client.httpx,
        "AsyncClient",
        lambda **options: real_client(transport=httpx.MockTransport(handle), **options),
    )
    return requests


def run_delegated(tool, *arguments):
    async def call():
        with delegated_to("delegated-token"):
            return await tool(*arguments)

    return asyncio.run(call())


def test_appointments_are_read_with_the_delegated_token(monkeypatch):
    requests = use_node(monkeypatch, body=[APPOINTMENT])

    result = run_delegated(account_tools.listar_meus_agendamentos)

    assert str(requests[0].url) == "http://node.test/assistant/tools/appointments"
    assert requests[0].headers["Authorization"] == "Bearer delegated-token"
    assert result["agendamentos"][0]["situacao"] == "aguardando confirmação da oficina"
    assert result["agendamentos"][0]["veiculo"] == "Fiat Uno, placa ABC1D23"


def test_cancellation_is_only_proposed(monkeypatch):
    requests = use_node(monkeypatch, 201, {"summary": "Cancelar o agendamento"})

    result = run_delegated(account_tools.cancelar_agendamento, "../../faqs", " viagem ")

    assert result == {"aguardando_confirmacao": True, "resumo": "Cancelar o agendamento"}
    assert requests[0].url.raw_path == b"/assistant/tools/appointments/..%2F..%2Ffaqs/cancellation"
    assert json.loads(requests[0].content) == {"reason": "viagem"}


@pytest.mark.parametrize(
    "status_code, body, message",
    [
        (404, {"error": ["Agendamento não encontrado"]}, "Agendamento não encontrado"),
        (401, {"error": "Invalid token"}, account_tools.UNAVAILABLE),
        (500, {"error": "Internal server error"}, account_tools.UNAVAILABLE),
    ],
)
def test_refusals_are_reported_without_internal_details(monkeypatch, status_code, body, message):
    use_node(monkeypatch, status_code, body)

    assert run_delegated(account_tools.cancelar_agendamento, "a1") == {"erro": message}


def test_account_tools_require_a_delegated_token(monkeypatch):
    requests = use_node(monkeypatch)

    result = asyncio.run(account_tools.listar_meus_agendamentos())

    assert result == {"erro": account_tools.NOT_SIGNED_IN}
    assert requests == []


def test_token_does_not_outlive_the_turn():
    with delegated_to("delegated-token"):
        pass

    assert current_delegation_token() is None


def test_tools_never_take_the_client_identity_as_argument():
    for tool in support_agent.tools:
        arguments = tool.__code__.co_varnames[: tool.__code__.co_argcount]
        assert not {"user_id", "client_id", "cliente_id", "token"} & set(arguments)


VEHICLE = {"id": "v1", "make": "Fiat", "model": "Uno", "year": 2015, "licensePlate": "ABC1D23", "vin": "X1"}


def test_vehicles_are_listed_with_the_delegated_token(monkeypatch):
    requests = use_node(monkeypatch, body=[VEHICLE])

    result = run_delegated(account_tools.listar_meus_veiculos)

    assert str(requests[0].url) == "http://node.test/assistant/tools/vehicles"
    assert result["veiculos"][0]["placa"] == "ABC1D23"


@pytest.mark.parametrize(
    "tool, arguments, path, payload",
    [
        (
            account_tools.cadastrar_veiculo,
            ("Fiat", "Uno", 2015, " ABC1D23 ", "X1"),
            "/assistant/tools/vehicles",
            {"make": "Fiat", "model": "Uno", "year": 2015, "licensePlate": "ABC1D23", "vin": "X1"},
        ),
        (account_tools.alterar_veiculo, ("v1", "", "Mobi"), "/assistant/tools/vehicles/v1/changes", {"model": "Mobi"}),
        (account_tools.excluir_veiculo, ("v1",), "/assistant/tools/vehicles/v1/removal", {}),
    ],
)
def test_vehicle_changes_are_only_proposed(monkeypatch, tool, arguments, path, payload):
    requests = use_node(monkeypatch, 201, {"summary": "Resumo"})

    result = run_delegated(tool, *arguments)

    assert result == {"aguardando_confirmacao": True, "resumo": "Resumo"}
    assert requests[0].url.path == path
    assert json.loads(requests[0].content) == payload


ORDER = {
    "id": "o1",
    "description": "Barulho no freio",
    "openedAt": "segunda-feira, 05/01/2027, 09:00",
    "status": "WAITING_APPROVAL",
    "vehicle": {"make": "Fiat", "model": "Uno", "licensePlate": "ABC1D23"},
    "services": ["Revisão de freios"],
    "budget": {"status": "PENDING", "total": 1234.5, "orderCount": 2, "paymentStatus": None},
}


def test_orders_are_described_in_plain_language(monkeypatch):
    requests = use_node(monkeypatch, body=[ORDER])

    order = run_delegated(account_tools.listar_minhas_ordens)["ordens"][0]

    assert str(requests[0].url) == "http://node.test/assistant/tools/orders"
    assert order["situacao"].startswith("aguardando a aprovação do orçamento")
    assert order["orcamento"] == {
        "situacao": "aguardando decisão",
        "total": "R$ 1.234,50",
        "observacao": "o total é de um orçamento com 2 ordens de serviço",
    }
    assert "historico" not in order


def test_order_details_include_the_steps(monkeypatch):
    history = [{"status": "RECEIVED", "at": "ontem"}]
    requests = use_node(monkeypatch, body={**ORDER, "budget": None, "history": history})

    order = run_delegated(account_tools.detalhar_ordem, "../faqs")["ordem"]

    assert requests[0].url.raw_path == b"/assistant/tools/orders/..%2Ffaqs"
    assert order["historico"] == [{"quando": "ontem", "etapa": "recebida"}]
    assert order["orcamento"] is None


BUDGET = {
    "id": "p1",
    "status": "PENDING",
    "total": 340,
    "awaitingDecision": True,
    "orders": [
        {
            "description": "Barulho no freio",
            "vehicle": {"make": "Fiat", "model": "Uno", "licensePlate": "ABC1D23"},
            "services": ["Revisão de freios"],
        }
    ],
}


def test_budgets_are_listed_with_their_items(monkeypatch):
    use_node(monkeypatch, body=[BUDGET])

    budget = run_delegated(account_tools.listar_meus_orcamentos)["orcamentos"][0]

    assert budget["total"] == "R$ 340,00"
    assert budget["pode_decidir_agora"] is True
    assert budget["itens"][0]["servicos"] == ["Revisão de freios"]


@pytest.mark.parametrize(
    "tool, arguments, path, payload",
    [
        (account_tools.aprovar_orcamento, ("p1",), "/assistant/tools/budgets/p1/approval", {}),
        (account_tools.recusar_orcamento, ("p1", " caro "), "/assistant/tools/budgets/p1/refusal", {"reason": "caro"}),
    ],
)
def test_budget_decisions_are_only_proposed(monkeypatch, tool, arguments, path, payload):
    requests = use_node(monkeypatch, 201, {"summary": "Resumo"})

    result = run_delegated(tool, *arguments)

    assert result == {"aguardando_confirmacao": True, "resumo": "Resumo"}
    assert requests[0].url.path == path
    assert json.loads(requests[0].content) == payload


PROFILE = {
    "name": "Ana Souza",
    "email": "ana@example.com",
    "phone": "11987654321",
    "documentType": "CPF",
    "document": "final 123",
    "address": {"street": "Rua A", "number": "10", "city": "São Paulo"},
}


def test_profile_is_described_with_the_document_masked(monkeypatch):
    use_node(monkeypatch, body=PROFILE)

    data = run_delegated(account_tools.consultar_meus_dados)["dados"]

    assert data["documento"] == "CPF final 123"
    assert data["endereco"]["logradouro"] == "Rua A"


def test_profile_changes_send_only_what_was_informed(monkeypatch):
    requests = use_node(monkeypatch, 201, {"summary": "Resumo"})

    async def change():
        with delegated_to("delegated-token"):
            return await account_tools.alterar_meus_dados(telefone=" 11912345678 ", numero="22", cep="01000-000")

    assert asyncio.run(change())["aguardando_confirmacao"] is True
    assert requests[0].url.path == "/assistant/tools/profile/changes"
    assert json.loads(requests[0].content) == {
        "phone": "11912345678",
        "address": {"number": "22", "zipCode": "01000-000"},
    }


def test_email_change_never_carries_a_password(monkeypatch):
    requests = use_node(monkeypatch, 201, {"summary": "Resumo"})

    run_delegated(account_tools.solicitar_troca_de_email, " nova@example.com ")

    assert json.loads(requests[0].content) == {"email": "nova@example.com"}
    assert account_tools.solicitar_troca_de_email.__code__.co_argcount == 1
