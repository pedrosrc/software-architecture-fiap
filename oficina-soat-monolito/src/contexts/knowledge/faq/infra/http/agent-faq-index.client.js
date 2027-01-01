import logger from '../../../../../shared/observability/logger.js'

const TIMEOUT_MS = 10 * 1000

export class AgentFaqIndex {
  save({ id, question, answer }) {
    return this.#send('/api/faq/index', { method: 'POST', body: JSON.stringify({ faq_id: id, question, answer }) })
  }

  remove(id) {
    return this.#send(`/api/faq/index/${encodeURIComponent(id)}`, { method: 'DELETE' }, [404])
  }

  async #send(path, options, acceptedStatuses = []) {
    const { AI_AGENT_URL: url, AI_AGENT_API_KEY: apiKey } = process.env
    if (!url || !apiKey) return true

    try {
      const response = await fetch(`${url.replace(/\/+$/, '')}${path}`, {
        ...options,
        headers: { 'Content-Type': 'application/json', 'X-Internal-API-Key': apiKey },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!response.ok && !acceptedStatuses.includes(response.status)) {
        throw new Error(`O agente respondeu ${response.status}`)
      }
      return true
    } catch (error) {
      logger.error({ err: error }, 'Falha ao atualizar o índice de FAQs do agente')
      return false
    }
  }
}
