import { getClient } from '../../../../../../src/contexts/billing/payment/infra/gateways/mercadopago/client.js'; 
import { MercadoPagoConfig } from 'mercadopago';

jest.mock('mercadopago', () => {
  return {
    MercadoPagoConfig: jest.fn()
  };
});

describe('Mercado Pago Client Config', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('deve instanciar o MercadoPagoConfig usando o token correto da variável de ambiente', async () => {
    const mockToken = 'APP_USR-123456789-TEST-TOKEN';
    process.env.MP_ACCESS_TOKEN = mockToken;

    const client = await getClient();

    expect(MercadoPagoConfig).toHaveBeenCalledTimes(1);
    expect(MercadoPagoConfig).toHaveBeenCalledWith({
      accessToken: mockToken,
      options: { timeout: 5000, maxRetries: 0 }
    });
    
    expect(client).toBeDefined();
  });

  it('deve passar undefined se a variável MP_ACCESS_TOKEN não estiver no .env', async () => {
    delete process.env.MP_ACCESS_TOKEN;

    await getClient();

    expect(MercadoPagoConfig).toHaveBeenCalledWith({
      accessToken: undefined,
      options: { timeout: 5000, maxRetries: 0 }
    });
  });
});