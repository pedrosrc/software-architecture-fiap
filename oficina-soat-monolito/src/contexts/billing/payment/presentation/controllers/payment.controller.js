import { createPaymentService } from '../../payment.module.js'
import logger from '../../../../../shared/observability/logger.js'
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

const paymentService = createPaymentService()

export class PaymentController {
  static async receivePayment(req, res) {
    try {
      const topic = req.body?.topic || req.query.topic || req.body?.type || req.query.type
      if (topic !== 'payment') {
        return res.status(200).send('Ignored topic')
      }
      const paymentId = req.body?.data?.id || req.query?.['data.id'] || req.query?.id
      if (!paymentId || !/^\d+$/.test(String(paymentId))) {
        return res.status(200).send('No ID found')
      }

      const { errors, unexpected, unavailable, notFound, ignored } = await paymentService.processPayment(paymentId)
      if (errors) {
        const status = [unavailable && 503, notFound && 404, unexpected && 500].find(Boolean) || 400
        return res.status(status).json({ error: errors })
      }
      if (ignored) return res.status(200).send('Ignored status')

      return res.status(201).json({ message: 'Payment created successfully' })
    } catch (error) {
      rethrowConflict(error)
      logger.error({ err: error }, 'Falha no callback de pagamento')
      return res.status(500).json({ error: 'Internal server error' })
    }
  }

  static async getAll(req, res) {
    try {
      const payments = await paymentService.getAll()
      return res.status(200).json(payments)
    } catch (error) {
      rethrowConflict(error)
      logger.error({ err: error }, 'Falha ao listar pagamentos')
      return res.status(500).json({ error: 'Internal server error' })
    }
  }

  static async sendLink(req, res) {
    try {
      const { errors, status, paymentLink } = await paymentService.sendPaymentLinkForProposal(req.params.proposalId)
      if (errors) return res.status(status).json({ error: errors })
      return res.status(200).json({ paymentLink })
    } catch (error) {
      rethrowConflict(error)
      logger.error({ err: error }, 'Falha ao reenviar link de pagamento')
      return res.status(500).json({ error: 'Internal server error' })
    }
  }
}
