import { jest } from '@jest/globals'
import { AgentClient } from '../../../../src/contexts/assistant/infra/http/agent.client.js'

const request = { userId: 'u1', sessionId: 's1', message: 'oi', delegationToken: 't' }

describe('AgentClient', () => {
  const realFetch = global.fetch

  beforeEach(() => {
    process.env.AI_AGENT_URL = 'http://agente/base/'
    process.env.AI_AGENT_API_KEY = 'chave'
  })

  afterAll(() => {
    global.fetch = realFetch
    delete process.env.AI_AGENT_URL
    delete process.env.AI_AGENT_API_KEY
  })

  it('chama o agente preservando o caminho configurado', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ reply: 'olá' }) })

    await expect(new AgentClient().reply(request)).resolves.toBe('olá')

    expect(global.fetch.mock.calls[0][0]).toBe('http://agente/base/api/chat')
  })

  it.each([
    ['o agente recusa', () => Promise.resolve({ ok: false, status: 500 })],
    ['a rede falha', () => Promise.reject(new Error('sem rede'))],
  ])('informa indisponibilidade quando %s', async (_, answer) => {
    global.fetch = jest.fn(answer)

    await expect(new AgentClient().reply(request)).rejects.toMatchObject({ status: 503 })
  })
})
