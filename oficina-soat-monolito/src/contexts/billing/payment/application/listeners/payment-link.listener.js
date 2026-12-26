import logger from '../../../../../shared/observability/logger.js'

export function registerPaymentLinkListener(eventBus, paymentService) {
  eventBus.on('Order:Closed', async ({ proposalId }) => {
    const { errors } = await paymentService.sendPaymentLinkForProposal(proposalId)
    if (errors) logger.info({ proposalId, errors }, 'Link de pagamento não enviado')
  })
}
