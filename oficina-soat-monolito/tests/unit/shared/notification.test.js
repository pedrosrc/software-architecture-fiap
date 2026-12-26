import { EventEmitter } from 'events';
import nodemailer from 'nodemailer';
import { NodemailerAdapter } from '../../../src/shared/notification/infra/nodemailer-adapter.js';
import { registerStatusChangeEmail } from '../../../src/shared/notification/application/send-email-status-change.js';
import { registerProposalCreatedEmail } from '../../../src/shared/notification/application/send-email-proposal-created.js';
import { registerPaymentLinkListener } from '../../../src/contexts/billing/payment/application/listeners/payment-link.listener.js';

jest.mock('nodemailer', () => ({ createTransport: jest.fn(() => ({ sendMail: jest.fn() })) }));

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('NodemailerAdapter', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv, SMTP_HOST: '', SMTP_PORT: '', SMTP_SECURE: '', SMTP_USER: '', SMTP_PASS: '' };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('trata variáveis vazias como ausentes', async () => {
    await new NodemailerAdapter().send('a@example.com', 's', 'b');

    expect(nodemailer.createTransport).toHaveBeenCalledWith({ host: 'localhost', port: 1025, secure: false, ignoreTLS: true });
  });

  it('usa autenticação quando há usuário', async () => {
    Object.assign(process.env, { NODE_ENV: 'production', SMTP_HOST: 'smtp.example.com', SMTP_PORT: '465', SMTP_SECURE: 'true', SMTP_USER: 'u', SMTP_PASS: 'p' });

    await new NodemailerAdapter().send('a@example.com', 's', 'b');

    expect(nodemailer.createTransport).toHaveBeenCalledWith({ host: 'smtp.example.com', port: 465, secure: true, auth: { user: 'u', pass: 'p' } });
  });
});

describe('listeners', () => {
  it('enviam e-mails e toleram falhas', async () => {
    const eventBus = new EventEmitter();
    const mailer = { send: jest.fn().mockRejectedValue(new Error('smtp')) };
    registerStatusChangeEmail(eventBus, mailer);
    registerProposalCreatedEmail(eventBus, mailer);

    eventBus.emit('Order:StatusUpdated', { orderId: 1, clientEmail: 'a@example.com', newStatus: 'FINISHED' });
    eventBus.emit('Proposal:Created', { clientEmail: 'a@example.com', proposalTitle: 't', clientName: 'n' });
    await flush();

    expect(mailer.send).toHaveBeenCalledTimes(2);
  });

  it('solicitam o link de pagamento ao encerrar uma ordem', async () => {
    const eventBus = new EventEmitter();
    const paymentService = {
      sendPaymentLinkForProposal: jest.fn().mockResolvedValueOnce({ errors: ['pendente'] }).mockResolvedValueOnce({}),
    };
    registerPaymentLinkListener(eventBus, paymentService);

    eventBus.emit('Order:Closed', { proposalId: 'p1' });
    eventBus.emit('Order:Closed', { proposalId: 'p2' });
    await flush();

    expect(paymentService.sendPaymentLinkForProposal.mock.calls).toEqual([['p1'], ['p2']]);
  });
});
