import logging

import httpx
from google.adk.tools import ToolContext

from app.agent import pending_questions
from app.core.config import get_settings
from app.services import embeddings, faq_vector_repository, node_api_client

logger = logging.getLogger(__name__)


async def buscar_faq(pergunta: str) -> dict:
    """Busca na base de conhecimento da oficina as FAQs mais parecidas com a pergunta.

    Args:
        pergunta: a dúvida do usuário sobre a oficina.

    Returns:
        "encontrado" indica se há FAQs próximas; "resultados" traz as perguntas e respostas.
    """
    embedding = await embeddings.embed_question(pergunta)
    matches = await faq_vector_repository.search_similar(embedding, get_settings().faq_max_distance)
    if not matches:
        return {"encontrado": False, "mensagem": "Nenhuma FAQ relevante foi encontrada.", "resultados": []}
    return {
        "encontrado": True,
        "resultados": [{"pergunta": match["question"], "resposta": match["answer"]} for match in matches],
    }


async def registrar_duvida_pendente(pergunta: str, tool_context: ToolContext) -> dict:
    """Registra uma dúvida sem resposta para que a equipe humana da oficina responda.

    Args:
        pergunta: a dúvida do usuário, completa e compreensível fora da conversa.

    Returns:
        "registrada" indica se o registro foi feito com sucesso.
    """
    try:
        faq = await node_api_client.create_pending_faq(pergunta)
    except httpx.HTTPError:
        logger.exception("Falha ao registrar dúvida pendente no monolito")
        return {"registrada": False, "mensagem": "Não foi possível registrar a dúvida agora."}
    pending_questions.remember(tool_context.state, faq["id"], pergunta)
    return {"registrada": True}
