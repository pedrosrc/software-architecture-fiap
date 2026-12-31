import logger from '../../../../shared/observability/logger.js'
import { AssistantError } from '../../domain/assistant.error.js'
import { MESSAGES } from '../../domain/assistant.constants.js'

const TIMEOUT_MS = 95 * 1000

export class AgentClient {
  async reply({ userId, sessionId, message, delegationToken }) {
    const { AI_AGENT_URL: url, AI_AGENT_API_KEY: apiKey } = process.env
    if (!url || !apiKey) throw new AssistantError(MESSAGES.UNAVAILABLE, 503)

    try {
      const response = await fetch(`${url.replace(/\/+$/, '')}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Internal-API-Key': apiKey },
        body: JSON.stringify({ user_id: userId, session_id: sessionId, message, delegation_token: delegationToken }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!response.ok) throw new Error(`O agente respondeu ${response.status}`)
      const { reply } = await response.json()
      return reply
    } catch (error) {
      logger.error({ err: error }, 'Falha ao consultar o agente de IA')
      throw new AssistantError(MESSAGES.UNAVAILABLE, 503)
    }
  }
}
