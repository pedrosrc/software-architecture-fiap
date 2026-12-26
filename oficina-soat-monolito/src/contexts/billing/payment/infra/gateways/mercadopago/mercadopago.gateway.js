import { Preference, Payment } from 'mercadopago'
import { getClient, GATEWAY_LIMITS } from './client.js'

const BODY_GRACE_MS = 500

function withDeadline(request) {
  let timer
  const deadline = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      reject(Object.assign(new Error('Tempo esgotado no Mercado Pago'), { name: 'MPConnectionError' }))
    }, GATEWAY_LIMITS.timeout + BODY_GRACE_MS)
  })
  return Promise.race([request, deadline]).finally(() => clearTimeout(timer))
}

function returnSettings() {
  const returnUrl = process.env.PAYMENT_RETURN_URL
  if (!returnUrl) return {}
  return {
    back_urls: { success: returnUrl, failure: returnUrl, pending: returnUrl },
    ...(returnUrl.startsWith('https://') && { auto_return: 'approved' }),
  }
}

export async function generatePaymentLink(proposalData) {
  const preference = new Preference(await getClient())

  const response = await withDeadline(preference.create({
    body: {
      items: [
        {
          title: 'OFICINA TECHCHALLENGE - Serviços mecânicos especializados',
          quantity: 1,
          unit_price: proposalData.totalAmount
        }
      ],
      ...returnSettings(),
      ...(process.env.MP_WEBHOOK_URL && { notification_url: process.env.MP_WEBHOOK_URL }),
      external_reference: proposalData.id
    }
  }))
  return { paymentLink: response.init_point }
}

export async function getPaymentById(paymentId) {
  const payment = new Payment(await getClient())
  return withDeadline(payment.get({ id: paymentId }))
}
