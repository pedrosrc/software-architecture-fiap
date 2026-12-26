import { generatePaymentLink, getPaymentById } from '../../../../../../src/contexts/billing/payment/infra/gateways/mercadopago/mercadopago.gateway.js';
import { getClient } from '../../../../../../src/contexts/billing/payment/infra/gateways/mercadopago/client.js'; 
import { Preference, Payment } from 'mercadopago';

jest.mock('../../../../../../src/contexts/billing/payment/infra/gateways/mercadopago/client.js', () => ({
  getClient: jest.fn(),
}));

jest.mock('mercadopago', () => ({
  Preference: jest.fn(),
  Payment: jest.fn(),
}));

describe('Mercado Pago Gateway', () => {
  const originalEnv = process.env;
  let mockPreferenceCreate;
  let mockPaymentGet;

  beforeEach(() => {
    jest.clearAllMocks();
    
    process.env = { ...originalEnv };
    process.env.MP_WEBHOOK_URL = 'https://meu-sistema.com/webhook';
    process.env.PAYMENT_RETURN_URL = 'https://oficina.example.com/retorno';

    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});

    getClient.mockResolvedValue('MOCK_MP_CLIENT');

    mockPreferenceCreate = jest.fn();
    mockPaymentGet = jest.fn();

    Preference.mockImplementation(() => ({
      create: mockPreferenceCreate,
    }));
    
    Payment.mockImplementation(() => ({
      get: mockPaymentGet,
    }));
  });

  afterAll(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  describe('generatePaymentLink', () => {
    it('deve gerar o link de pagamento passando a estrutura correta para o SDK', async () => {
      const proposalData = {
        id: 123,
        totalAmount: 1500.50
      };
      
      const mockMpResponse = { init_point: 'https://sandbox.mercadopago.com/checkout/123' };
      mockPreferenceCreate.mockResolvedValue(mockMpResponse);

      const result = await generatePaymentLink(proposalData);

      expect(getClient).toHaveBeenCalledTimes(1);
      
      expect(Preference).toHaveBeenCalledWith('MOCK_MP_CLIENT');

      expect(mockPreferenceCreate).toHaveBeenCalledWith({
        body: {
          items: [
            {
              title: 'OFICINA TECHCHALLENGE - Serviços mecânicos especializados',
              quantity: 1,
              unit_price: 1500.50
            }
          ],
          back_urls: {
            success: 'https://oficina.example.com/retorno',
            failure: 'https://oficina.example.com/retorno',
            pending: 'https://oficina.example.com/retorno'
          },
          auto_return: "approved",
          notification_url: 'https://meu-sistema.com/webhook',
          external_reference: 123
        }
      });

      expect(result).toEqual({ paymentLink: mockMpResponse.init_point });
    });
  });

  describe('getPaymentById', () => {
    it('deve buscar e retornar os detalhes de um pagamento com sucesso', async () => {
      const paymentId = 'mp_98765';
      const mockPaymentResponse = { id: paymentId, status: 'approved', transaction_amount: 1500.50 };
      
      mockPaymentGet.mockResolvedValue(mockPaymentResponse);

      const result = await getPaymentById(paymentId);

      expect(getClient).toHaveBeenCalledTimes(1);
      expect(Payment).toHaveBeenCalledWith('MOCK_MP_CLIENT');
      
      expect(mockPaymentGet).toHaveBeenCalledWith({ id: paymentId });
      expect(result).toEqual(mockPaymentResponse);
    });

    it('deve propagar falhas do gateway', async () => {
      const mockError = new Error('Falha de conexão com a API');
      mockPaymentGet.mockRejectedValue(mockError);

      await expect(getPaymentById('mp_ERROR')).rejects.toThrow(mockError);
    });

    it('não deve enviar URLs opcionais quando não configuradas', async () => {
      process.env.PAYMENT_RETURN_URL = '';
      process.env.MP_WEBHOOK_URL = '';
      mockPreferenceCreate.mockResolvedValue({ init_point: 'link' });

      await generatePaymentLink({ id: 'p1', totalAmount: 10 });

      const { body } = mockPreferenceCreate.mock.calls[0][0];
      expect(body).not.toHaveProperty('back_urls');
      expect(body).not.toHaveProperty('auto_return');
      expect(body).not.toHaveProperty('notification_url');
    });

    it('não deve pedir retorno automático para URL sem https', async () => {
      process.env.PAYMENT_RETURN_URL = 'http://localhost:3000/retorno';
      mockPreferenceCreate.mockResolvedValue({ init_point: 'link' });

      await generatePaymentLink({ id: 'p1', totalAmount: 10 });

      expect(mockPreferenceCreate.mock.calls[0][0].body).not.toHaveProperty('auto_return');
    });
  });
});