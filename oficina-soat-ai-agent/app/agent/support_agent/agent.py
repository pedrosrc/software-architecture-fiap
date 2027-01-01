from google.adk.agents import LlmAgent
from google.adk.models import Gemini
from google.genai import types

from app.agent.account_tools import (
    alterar_meus_dados,
    alterar_veiculo,
    aprovar_orcamento,
    cadastrar_veiculo,
    cancelar_agendamento,
    consultar_meus_dados,
    detalhar_ordem,
    excluir_veiculo,
    listar_meus_agendamentos,
    listar_meus_orcamentos,
    listar_meus_veiculos,
    listar_minhas_ordens,
    recusar_orcamento,
    solicitar_troca_de_email,
)
from app.agent.instructions import SUPPORT_AGENT_INSTRUCTION
from app.agent.tools import buscar_faq, registrar_duvida_pendente
from app.core.config import GEMINI_TIMEOUT_MS, get_settings

support_agent = LlmAgent(
    name="support_agent",
    model=Gemini(
        model=get_settings().agent_model,
        retry_options=types.HttpRetryOptions(attempts=5, initial_delay=1, max_delay=10),
    ),
    description="Assistente de suporte da oficina baseado na base de FAQs.",
    instruction=SUPPORT_AGENT_INSTRUCTION,
    generate_content_config=types.GenerateContentConfig(
        http_options=types.HttpOptions(timeout=GEMINI_TIMEOUT_MS),
    ),
    tools=[
        buscar_faq,
        registrar_duvida_pendente,
        listar_meus_agendamentos,
        cancelar_agendamento,
        listar_meus_veiculos,
        cadastrar_veiculo,
        alterar_veiculo,
        excluir_veiculo,
        listar_minhas_ordens,
        detalhar_ordem,
        listar_meus_orcamentos,
        aprovar_orcamento,
        recusar_orcamento,
        consultar_meus_dados,
        alterar_meus_dados,
        solicitar_troca_de_email,
    ],
)

root_agent = support_agent
