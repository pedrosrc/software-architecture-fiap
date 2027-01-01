import asyncio
import base64
import hashlib
import hmac
import json
import os
import time

import httpx
import pytest

from app.agent import account_tools
from app.agent.delegation import delegated_to
from app.agent.support_agent.agent import root_agent
from app.core.config import get_settings

API_URL = os.environ.get("CONTRACT_API_URL", "")
PASSWORD = "oficina-dev-123"
FAQ_TOOLS = {"buscar_faq", "registrar_duvida_pendente"}

pytestmark = pytest.mark.skipif(not API_URL, reason="exige a API no ar, com os dados de desenvolvimento")

called = set()


def _encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _delegation_token(user_id: str) -> str:
    now = int(time.time())
    payload = {"id": user_id, "type": "assistant", "conversationId": "contrato", "iat": now, "exp": now + 120}
    unsigned = ".".join(_encode(json.dumps(part).encode()) for part in ({"alg": "HS256", "typ": "JWT"}, payload))
    signature = hmac.new(os.environ["CONTRACT_JWT_SECRET"].encode(), unsigned.encode(), hashlib.sha256).digest()
    return f"{unsigned}.{_encode(signature)}"


class Client:
    def __init__(self, email: str):
        session = httpx.post(f"{API_URL}/auth/login", json={"identifier": email, "password": PASSWORD})
        session.raise_for_status()
        self.user_id = session.json()["user"]["id"]
        self.headers = {"Authorization": f"Bearer {session.json()['access_token']}"}

    def use(self, tool, *arguments, **options):
        async def call():
            with delegated_to(_delegation_token(self.user_id)):
                return await tool(*arguments, **options)

        called.add(tool.__name__)
        result = asyncio.run(call())
        assert "erro" not in result, result
        return result


@pytest.fixture(autouse=True)
def real_api(monkeypatch):
    monkeypatch.setattr(get_settings(), "node_api_url", API_URL)


@pytest.fixture
def confirmed(monkeypatch):
    actions = []
    original = account_tools.node_api_client._propose

    async def remember(*arguments, **options):
        action = await original(*arguments, **options)
        actions.append(action)
        return action

    monkeypatch.setattr(account_tools.node_api_client, "_propose", remember)

    def confirm(client, tool, *arguments, password=None, **options):
        client.use(tool, *arguments, **options)
        response = httpx.post(
            f"{API_URL}/assistant/actions/{actions[-1]['id']}/confirm",
            headers=client.headers,
            json={"password": password} if password else {},
        )
        assert response.status_code == 200, response.text

    return confirm


def test_every_account_tool_works_against_the_api(confirmed):
    ana = Client("ana@dev.oficina")

    appointment = ana.use(account_tools.listar_meus_agendamentos)["agendamentos"][0]
    confirmed(ana, account_tools.cancelar_agendamento, appointment["id"], "Vou viajar")

    confirmed(ana, account_tools.cadastrar_veiculo, "Fiat", "Uno", 2015, "ABC1D23", "9BWCONTRATO000001")
    vehicles = ana.use(account_tools.listar_meus_veiculos)["veiculos"]
    added = next(vehicle for vehicle in vehicles if vehicle["placa"] == "ABC1D23")
    confirmed(ana, account_tools.alterar_veiculo, added["id"], ano=2016)
    confirmed(ana, account_tools.excluir_veiculo, added["id"])

    order = ana.use(account_tools.listar_minhas_ordens)["ordens"][0]
    ana.use(account_tools.detalhar_ordem, order["id"])

    pending = next(b for b in ana.use(account_tools.listar_meus_orcamentos)["orcamentos"] if b["pode_decidir_agora"])
    confirmed(ana, account_tools.recusar_orcamento, pending["id"], "Vou esperar")

    assert ana.use(account_tools.consultar_meus_dados)["dados"]["documento"].startswith("CPF final")
    confirmed(ana, account_tools.alterar_meus_dados, telefone="11911112222")
    confirmed(ana, account_tools.solicitar_troca_de_email, "ana.nova@dev.oficina", password=PASSWORD)

    bruno = Client("bruno@dev.oficina")
    shared = next(b for b in bruno.use(account_tools.listar_meus_orcamentos)["orcamentos"] if b["pode_decidir_agora"])
    confirmed(bruno, account_tools.aprovar_orcamento, shared["id"])

    offered = {getattr(tool, "__name__", "") for tool in root_agent.tools}
    assert offered - FAQ_TOOLS <= called
