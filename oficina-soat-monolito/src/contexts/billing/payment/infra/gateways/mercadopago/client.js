import { MercadoPagoConfig } from 'mercadopago'

export const GATEWAY_LIMITS = { timeout: 5000, maxRetries: 0 }

export async function getClient() {
  return new MercadoPagoConfig({
    accessToken: process.env.MP_ACCESS_TOKEN,
    options: { ...GATEWAY_LIMITS }
  })
}
