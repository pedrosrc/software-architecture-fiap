import { PaymentController } from '../../../../../src/contexts/billing/payment/presentation/controllers/payment.controller.js';
import { PaymentService } from '../../../../../src/contexts/billing/payment/application/services/payment.service.js';

jest.mock('../../../../../src/contexts/billing/payment/application/services/payment.service.js');

const response = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  res.send = jest.fn().mockReturnValue(res);
  return res;
};
const callback = (body, query = {}) => ({ body, query });

describe('PaymentController', () => {
  const service = PaymentService.prototype;

  it('ignora outros tópicos', async () => {
    const res = response();
    await PaymentController.receivePayment(callback({ type: 'merchant_order' }), res);
    expect(res.send).toHaveBeenCalledWith('Ignored topic');
  });

  it('ignora notificação sem id', async () => {
    const res = response();
    await PaymentController.receivePayment(callback(undefined, { topic: 'payment' }), res);
    expect(res.send).toHaveBeenCalledWith('No ID found');
  });

  it.each([
    [{ payment: {} }, 201],
    [{ ignored: 'x' }, 200],
    [{ errors: ['inválido'] }, 400],
    [{ errors: ['falha'], unexpected: true }, 500],
  ])('responde %p com %i', async (result, status) => {
    service.processPayment.mockResolvedValue(result);
    const res = response();

    await PaymentController.receivePayment(callback({ type: 'payment', data: { id: '9' } }), res);

    expect(service.processPayment).toHaveBeenCalledWith('9');
    expect(res.status).toHaveBeenCalledWith(status);
  });

  it('lista pagamentos e trata falhas', async () => {
    service.getAll.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('db'));
    const ok = response();
    const failed = response();

    await PaymentController.getAll({}, ok);
    await PaymentController.getAll({}, failed);

    expect(ok.status).toHaveBeenCalledWith(200);
    expect(failed.status).toHaveBeenCalledWith(500);
  });

  it('reenvia o link ou devolve o motivo da recusa', async () => {
    service.sendPaymentLinkForProposal
      .mockResolvedValueOnce({ paymentLink: 'link' })
      .mockResolvedValueOnce({ status: 409, errors: ['pendente'] })
      .mockRejectedValueOnce(new Error('falha'));
    const responses = [response(), response(), response()];

    for (const res of responses) {
      await PaymentController.sendLink({ params: { proposalId: 'p1' } }, res);
    }

    expect(responses.map((res) => res.status.mock.calls[0][0])).toEqual([200, 409, 500]);
  });

  it('responde 500 quando o processamento lança', async () => {
    service.processPayment.mockRejectedValue(new Error('falha'));
    const res = response();

    await PaymentController.receivePayment(callback({ type: 'payment', data: { id: '9' } }), res);

    expect(res.status).toHaveBeenCalledWith(500);
  });
});
