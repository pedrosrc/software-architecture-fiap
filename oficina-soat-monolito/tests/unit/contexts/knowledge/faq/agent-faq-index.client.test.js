import { AgentFaqIndex } from '../../../../../src/contexts/knowledge/faq/infra/http/agent-faq-index.client.js';

describe('AgentFaqIndex', () => {
  const originalEnv = { ...process.env };
  const faq = { id: 'f1', question: 'q', answer: 'a' };
  let index;

  beforeEach(() => {
    process.env.AI_AGENT_URL = 'http://agent/';
    process.env.AI_AGENT_API_KEY = 'key';
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    index = new AgentFaqIndex();
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('envia a FAQ para indexação com a chave interna', async () => {
    expect(await index.save(faq)).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith('http://agent/api/faq/index', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ faq_id: 'f1', question: 'q', answer: 'a' }),
      headers: expect.objectContaining({ 'X-Internal-API-Key': 'key' }),
    }));
  });

  it('considera removida a FAQ que não estava indexada', async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 404 });
    expect(await index.remove('f1')).toBe(true);
  });

  it('informa falha quando o agente recusa ou não responde', async () => {
    global.fetch.mockResolvedValueOnce({ ok: false, status: 503 }).mockRejectedValueOnce(new Error('offline'));
    expect(await index.save(faq)).toBe(false);
    expect(await index.remove('f1')).toBe(false);
  });

  it('não chama ninguém quando o agente não está configurado', async () => {
    delete process.env.AI_AGENT_URL;
    expect(await index.save(faq)).toBe(true);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
