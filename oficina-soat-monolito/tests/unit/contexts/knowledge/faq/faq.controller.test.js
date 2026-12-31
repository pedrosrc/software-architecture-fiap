import { FaqController } from '../../../../../src/contexts/knowledge/faq/presentation/controllers/faq.controller.js';
import { FaqService } from '../../../../../src/contexts/knowledge/faq/application/services/faq.service.js';

jest.mock('../../../../../src/contexts/knowledge/faq/application/services/faq.service.js');
jest.mock('../../../../../src/contexts/knowledge/faq/infra/prisma/faq.repository.js');

const faq = { id: 'f1', question: 'q' };

const scenarios = [
  { handler: 'create', method: 'create', success: { faq }, status: 201, failure: 400, args: [{ question: 'q' }] },
  { handler: 'get', method: 'get', success: { faq }, status: 200, failure: 404, args: ['f1'] },
  { handler: 'list', method: 'list', success: { faqs: [faq] }, status: 200, failure: 400, args: [{ status: 'PENDING' }] },
  { handler: 'update', method: 'update', success: { faq }, status: 200, failure: 400, args: ['f1', { question: 'q' }] },
  { handler: 'delete', method: 'delete', success: {}, status: 204, failure: 400, args: ['f1'] },
];

describe.each(scenarios)('FaqController.$handler', ({ handler, method, success, status, failure, args }) => {
  const req = { body: { question: 'q' }, params: { id: 'f1' }, query: { status: 'PENDING' } };
  let res;

  beforeEach(() => {
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      sendStatus: jest.fn().mockReturnThis(),
    };
  });

  it(`responde ${status} em caso de sucesso`, async () => {
    FaqService.prototype[method].mockResolvedValue(success);
    await FaqController[handler](req, res);
    expect(FaqService.prototype[method]).toHaveBeenCalledWith(...args);
    expect(status === 204 ? res.sendStatus : res.status).toHaveBeenCalledWith(status);
  });

  it(`responde ${failure} quando há erros`, async () => {
    FaqService.prototype[method].mockResolvedValue({ errors: ['erro'] });
    await FaqController[handler](req, res);
    expect(res.status).toHaveBeenCalledWith(failure);
    expect(res.json).toHaveBeenCalledWith({ error: ['erro'] });
  });

  it('responde 500 em caso de exceção', async () => {
    FaqService.prototype[method].mockRejectedValue(new Error('falha'));
    await FaqController[handler](req, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});
