import { generatePaymentLink, getPaymentById } from '../../infra/gateways/mercadopago/mercadopago.gateway.js'
import { PaymentValidator } from '../validators/payment.validator.js'
import { GATEWAY_STATUS } from '../../domain/constants/payment.constants.js'
import { currentStatus } from '../../../../workshop/service_order/domain/current_status.js'
import { runInTransaction } from '../../../../../shared/database/transaction.js'
import { roundToCents } from '../../../proposal/domain/billable-total.js'
import logger from '../../../../../shared/observability/logger.js'
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

const COMPLETED_ORDER_STATUSES = ['FINISHED', 'DELIVERED']
const REVERSAL_STATUSES = ['refunded', 'charged_back']

const isGatewayUnavailable = (error) =>
  error?.name === 'MPConnectionError' || error?.status === 429 || error?.status >= 500

export class PaymentService {
  constructor(paymentRepository, proposalRepository, mailer) {
    this.paymentRepository = paymentRepository
    this.proposalRepository = proposalRepository
    this.mailer = mailer
  }

  async sendPaymentLinkForProposal(proposalId) {
    try {
      const proposal = await this.proposalRepository.findForBilling(proposalId)
      const refusal = this.findLinkRefusal(proposal)
      if (refusal) return refusal

      const { paymentLink } = await generatePaymentLink(proposal)
      await this.mailer.send(
        proposal.client.user.email,
        'Seu link de pagamento está pronto',
        `<p>Olá ${proposal.client.user.name}, o serviço foi finalizado. Valor total: R$ ${proposal.totalAmount.toFixed(2)}.</p><p><a href="${paymentLink}">Pagar agora</a></p>`
      )
      return { paymentLink }
    } catch (error) {
      rethrowConflict(error)
      logger.error({ err: error, proposalId }, 'Falha ao enviar o link de pagamento')
      const status = isGatewayUnavailable(error) ? 503 : 502
      return { status, errors: ['Não foi possível enviar o link de pagamento'] }
    }
  }

  findLinkRefusal(proposal) {
    const refuse = (status, reason) => ({ status, errors: [reason] })
    if (!proposal) return refuse(404, 'Orçamento não encontrado')
    if (proposal.status === 'REFUSED') return refuse(409, 'Orçamento recusado')
    if (proposal.payment?.status === 'APPROVED') return refuse(409, 'Orçamento já pago')
    if (proposal.status !== 'ACCEPTED') return refuse(409, 'Orçamento ainda não aceito')

    const activeOrders = proposal.serviceOrders.filter(
      (order) => !order.deletedAt && currentStatus(order.status) !== 'CANCELLED'
    )
    const completed = activeOrders.every((order) => COMPLETED_ORDER_STATUSES.includes(currentStatus(order.status)))
    if (activeOrders.length === 0 || !completed) {
      return refuse(409, 'Há ordens de serviço não finalizadas neste orçamento')
    }

    if (proposal.totalAmount <= 0) return refuse(409, 'Orçamento sem valor a cobrar')
    if (!process.env.MP_ACCESS_TOKEN) {
      logger.warn('MP_ACCESS_TOKEN não configurado; link de pagamento não gerado')
      return refuse(503, 'Gateway de pagamento não configurado')
    }
    return null
  }

  async processPayment(paymentId) {
    if (!process.env.MP_ACCESS_TOKEN) {
      logger.warn('MP_ACCESS_TOKEN não configurado; notificação de pagamento não processada')
      return { errors: [{ error: 'Gateway de pagamento não configurado' }], unavailable: true }
    }

    try {
      const consulted = await this.consultGateway(paymentId)
      if (!consulted.data) return consulted

      const validator = new PaymentValidator(consulted.data, this.paymentRepository, this.proposalRepository)
      const errors = await validator.validateCreate()
      if (errors.length > 0) {
        return { errors }
      }

      return await runInTransaction(() => this.record(paymentId, consulted.data.proposalId))
    } catch (error) {
      rethrowConflict(error)
      if (error?.status === 404) {
        logger.warn(`Pagamento ${paymentId} não existe no Mercado Pago.`)
        return { errors: [{ error: 'Payment not found in gateway' }], notFound: true }
      }
      logger.error({ err: error, paymentId }, 'Falha ao processar pagamento')
      if (isGatewayUnavailable(error)) {
        return { errors: [{ error: 'Gateway de pagamento indisponível' }], unavailable: true }
      }
      return { errors: [{ error: 'Internal server error' }], unexpected: true }
    }
  }

  async consultGateway(paymentId) {
    const gatewayPayment = await getPaymentById(paymentId)

    if (!gatewayPayment) {
      logger.warn(`Pagamento ${paymentId} não encontrado no Mercado Pago.`)
      return { errors: [{ error: 'Payment not found in gateway' }] }
    }

    const gatewayStatus = String(gatewayPayment.status).toLowerCase()
    const status = GATEWAY_STATUS[gatewayStatus]
    if (!status) {
      logger.warn(`Pagamento ${paymentId} com status não tratado: ${gatewayPayment.status}`)
      return { ignored: gatewayPayment.status }
    }

    return {
      reversed: REVERSAL_STATUSES.includes(gatewayStatus),
      data: {
        proposalId: gatewayPayment.external_reference,
        amount: gatewayPayment.transaction_amount,
        status,
        gatewayPaymentId: String(paymentId),
      },
    }
  }

  async record(paymentId, proposalId) {
    await this.proposalRepository.lock(proposalId)
    const current = await this.consultGateway(paymentId)
    if (!current.data) return current

    const existing = await this.paymentRepository.findByProposalId(proposalId)
    if (existing?.status === 'APPROVED') {
      const sameAttempt = existing.gatewayPaymentId === current.data.gatewayPaymentId
      if (!sameAttempt || !current.reversed) return { payment: existing }
    }

    return { payment: await this.paymentRepository.create(await this.checkAmount(current.data)) }
  }

  async checkAmount(data) {
    if (data.status !== 'APPROVED') return data

    const { totalAmount } = await this.proposalRepository.findById(data.proposalId)
    if (roundToCents(data.amount) === roundToCents(totalAmount)) return data

    logger.warn(
      { proposalId: data.proposalId, gatewayPaymentId: data.gatewayPaymentId, paid: data.amount, due: totalAmount },
      'Valor pago difere do valor devido; pagamento mantido como pendente'
    )
    return { ...data, status: 'PENDING' }
  }

  async getAll() {
    return this.paymentRepository.findAll()
  }
}
