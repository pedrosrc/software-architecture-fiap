import { PaymentService } from '../../../../../src/contexts/billing/payment/application/services/payment.service.js';
import { generatePaymentLink, getPaymentById } from '../../../../../src/contexts/billing/payment/infra/gateways/mercadopago/mercadopago.gateway.js';

jest.mock('../../../../../src/contexts/billing/payment/infra/gateways/mercadopago/mercadopago.gateway.js', () => ({
  generatePaymentLink: jest.fn(),
  getPaymentById: jest.fn(),
}));
jest.mock('../../../../../src/shared/database/transaction.js', () => ({
  runInTransaction: (work) => work(),
}));

const order = (status, extra = {}) => ({ status: [{ status, createdAt: new Date() }], deletedAt: null, ...extra });
const billable = (overrides = {}) => ({
  id: 'p1',
  status: 'ACCEPTED',
  totalAmount: 500,
  payment: null,
  client: { user: { name: 'Ana', email: 'ana@example.com' } },
  serviceOrders: [order('FINISHED')],
  ...overrides,
});

describe('PaymentService', () => {
  let paymentRepository;
  let proposalRepository;
  let mailer;
  let service;
  const originalToken = process.env.MP_ACCESS_TOKEN;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.MP_ACCESS_TOKEN = 'token-ficticio';
    paymentRepository = { create: jest.fn(), findByProposalId: jest.fn(), findAll: jest.fn() };
    proposalRepository = { findForBilling: jest.fn(), findById: jest.fn(), lock: jest.fn() };
    mailer = { send: jest.fn() };
    service = new PaymentService(paymentRepository, proposalRepository, mailer);
  });

  afterAll(() => {
    process.env.MP_ACCESS_TOKEN = originalToken;
  });

  describe('sendPaymentLinkForProposal', () => {
    it('gera o link e envia por e-mail', async () => {
      proposalRepository.findForBilling.mockResolvedValue(billable());
      generatePaymentLink.mockResolvedValue({ paymentLink: 'https://mp.example.com/1' });

      const result = await service.sendPaymentLinkForProposal('p1');

      expect(result).toEqual({ paymentLink: 'https://mp.example.com/1' });
      expect(mailer.send).toHaveBeenCalledWith('ana@example.com', expect.any(String), expect.stringContaining('https://mp.example.com/1'));
    });

    it('ignora ordens canceladas ao avaliar a conclusão', async () => {
      proposalRepository.findForBilling.mockResolvedValue(
        billable({ serviceOrders: [order('DELIVERED'), order('CANCELLED'), order('RECEIVED', { deletedAt: new Date() })] })
      );
      generatePaymentLink.mockResolvedValue({ paymentLink: 'link' });

      expect(await service.sendPaymentLinkForProposal('p1')).toEqual({ paymentLink: 'link' });
    });

    it.each([
      ['orçamento inexistente', null, 404],
      ['orçamento recusado', billable({ status: 'REFUSED' }), 409],
      ['orçamento já pago', billable({ payment: { status: 'APPROVED' } }), 409],
      ['ordem em andamento', billable({ serviceOrders: [order('FINISHED'), order('IN_PROGRESS')] }), 409],
      ['todas canceladas', billable({ serviceOrders: [order('CANCELLED')] }), 409],
      ['valor zerado', billable({ totalAmount: 0 }), 409],
    ])('não envia quando há %s', async (_, proposal, status) => {
      proposalRepository.findForBilling.mockResolvedValue(proposal);

      const result = await service.sendPaymentLinkForProposal('p1');

      expect(result.status).toBe(status);
      expect(generatePaymentLink).not.toHaveBeenCalled();
    });

    it.each([undefined, ''])('não quebra sem MP_ACCESS_TOKEN (%p)', async (token) => {
      if (token === undefined) delete process.env.MP_ACCESS_TOKEN;
      else process.env.MP_ACCESS_TOKEN = token;
      proposalRepository.findForBilling.mockResolvedValue(billable());

      expect((await service.sendPaymentLinkForProposal('p1')).status).toBe(503);
    });

    it('devolve 502 quando o gateway falha', async () => {
      proposalRepository.findForBilling.mockResolvedValue(billable());
      generatePaymentLink.mockRejectedValue(new Error('gateway'));

      expect((await service.sendPaymentLinkForProposal('p1')).status).toBe(502);
    });
  });

  describe('processPayment', () => {
    const gatewayPayment = (status) => ({ external_reference: 'p1', transaction_amount: 500, status });

    beforeEach(() => {
      proposalRepository.findById.mockResolvedValue({ id: 'p1', totalAmount: 500 });
    });

    it.each([
      ['approved', 'APPROVED'],
      ['in_process', 'PENDING'],
      ['cancelled', 'REJECTED'],
      ['refunded', 'REJECTED'],
    ])('traduz o status %s para %s', async (gatewayStatus, status) => {
      getPaymentById.mockResolvedValue(gatewayPayment(gatewayStatus));
      paymentRepository.create.mockResolvedValue({ id: 'pay' });

      const result = await service.processPayment(123);

      expect(paymentRepository.create).toHaveBeenCalledWith({
        proposalId: 'p1',
        amount: 500,
        status,
        gatewayPaymentId: '123',
      });
      expect(result).toEqual({ payment: { id: 'pay' } });
    });

    it('ignora status desconhecido', async () => {
      getPaymentById.mockResolvedValue(gatewayPayment('novidade'));

      expect(await service.processPayment('1')).toEqual({ ignored: 'novidade' });
      expect(paymentRepository.create).not.toHaveBeenCalled();
    });

    it('não sobrescreve um pagamento aprovado por outra tentativa', async () => {
      const approved = { status: 'APPROVED', gatewayPaymentId: '1' };
      getPaymentById.mockResolvedValue(gatewayPayment('rejected'));
      paymentRepository.findByProposalId.mockResolvedValue(approved);

      expect(await service.processPayment('2')).toEqual({ payment: approved });
      expect(paymentRepository.create).not.toHaveBeenCalled();
    });

    it('retorna erro quando o gateway não encontra o pagamento', async () => {
      getPaymentById.mockResolvedValue(null);

      expect(await service.processPayment('1')).toEqual({ errors: [{ error: 'Payment not found in gateway' }] });
    });

    it('retorna erros de validação', async () => {
      getPaymentById.mockResolvedValue({ ...gatewayPayment('approved'), transaction_amount: -1 });

      const result = await service.processPayment('1');

      expect(result.errors).toContain('amount é obrigatório e deve ser um número positivo.');
    });

    it('sinaliza falha inesperada quando a persistência quebra', async () => {
      getPaymentById.mockResolvedValue(gatewayPayment('approved'));
      paymentRepository.create.mockRejectedValue(new Error('db'));

      const result = await service.processPayment('1');

      expect(result).toEqual({ errors: [{ error: 'Internal server error' }], unexpected: true });
    });
  });

  it('lista os pagamentos', async () => {
    paymentRepository.findAll.mockResolvedValue([]);

    expect(await service.getAll()).toEqual([]);
  });
});
