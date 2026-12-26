import logger from '../../observability/logger.js'

export function registerStatusChangeEmail(eventBus, mailer) {
  eventBus.on('Order:StatusUpdated', async (data) => {
    try {
      const subject = `Atualização da OS #${data.orderId}`
      const body = `<p>Olá, o status da sua OS mudou para: <strong>${data.newStatus}</strong></p>`

      await mailer.send(data.clientEmail, subject, body)
    } catch (error) {
      logger.error({ err: error }, 'Falha ao enviar e-mail de notificação')
    }
  })
}
