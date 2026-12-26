import logger from '../../observability/logger.js'

export function registerProposalCreatedEmail(eventBus, mailer) {
  eventBus.on('Proposal:Created', async (data) => {
    try {
      const subject = `Nova proposta criada: ${data.proposalTitle}`
      const body = `<p>Olá ${data.clientName}, sua proposta "${data.proposalTitle}" foi criada com sucesso.</p>`

      await mailer.send(data.clientEmail, subject, body)
    } catch (error) {
      logger.error({ err: error }, 'Falha ao enviar e-mail de notificação')
    }
  })
}
