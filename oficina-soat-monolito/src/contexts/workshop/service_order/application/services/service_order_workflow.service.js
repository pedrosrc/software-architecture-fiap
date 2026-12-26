import { currentStatus } from '../../domain/current_status.js'
import { requiredResources } from '../../domain/required_resources.js'
import { finishedStatuses } from '../../domain/constants/service_order.constants.js'
import { publishAfterCommit } from '../../../../../shared/events/event-bus.js'

const DECISION_OUTCOMES = {
  ACCEPTED: { status: 'IN_PROGRESS', observation: 'Orçamento aprovado' },
  REFUSED: { status: 'CANCELLED', observation: 'Orçamento recusado' },
}

export class ServiceOrderWorkflow {
  constructor({ serviceOrderRepository, clientRepository, stockReservation, proposalIssuer, proposalRepository }) {
    this.proposalRepository = proposalRepository
    this.serviceOrderRepository = serviceOrderRepository
    this.clientRepository = clientRepository
    this.stockReservation = stockReservation
    this.proposalIssuer = proposalIssuer
  }

  async transition(serviceOrder, status, observation) {
    if (status === 'WAITING_APPROVAL' || status === 'FINISHED') await this.reserveStock(serviceOrder)
    if (status === 'CANCELLED') await this.releaseStock(serviceOrder)
    if (status === 'WAITING_APPROVAL') await this.proposalIssuer.ensureForServiceOrder(serviceOrder)

    const updated = await this.serviceOrderRepository.defineStatus(serviceOrder.id, status, observation)
    if (updated && status === 'CANCELLED' && updated.proposal?.id) {
      await this.proposalRepository.recalculateTotal(updated.proposal.id)
    }
    if (updated) await this.announce(updated, status)
    return updated
  }

  async applyProposalDecision(proposalId, decision, observation) {
    const outcome = DECISION_OUTCOMES[decision]
    const serviceOrderIds = await this.serviceOrderRepository.findIdsByProposal(proposalId)

    for (const serviceOrderId of serviceOrderIds) {
      await this.serviceOrderRepository.lock(serviceOrderId)
      const serviceOrder = await this.serviceOrderRepository.findById(serviceOrderId)
      const status = currentStatus(serviceOrder.status)
      if (serviceOrder.deletedAt || finishedStatuses.includes(status) || status === outcome.status) continue

      await this.transition(serviceOrder, outcome.status, observation || outcome.observation)
    }
  }

  async reserveStock(serviceOrder) {
    if (serviceOrder.stockReservedAt) return
    const withdrawalId = await this.stockReservation.withdraw(requiredResources(serviceOrder))
    await this.serviceOrderRepository.markStockReserved(serviceOrder.id, withdrawalId)
  }

  async releaseStock(serviceOrder) {
    if (!serviceOrder.stockReservedAt) return
    await this.stockReservation.giveBack(serviceOrder.stockReservationId)
    await this.serviceOrderRepository.clearStockReservation(serviceOrder.id)
  }

  async announce(serviceOrder, status) {
    const proposalId = serviceOrder.proposal?.id
    if (proposalId && (status === 'FINISHED' || status === 'CANCELLED')) {
      publishAfterCommit('Order:Closed', { orderId: serviceOrder.id, proposalId })
    }

    const clientId = serviceOrder.vehicle?.clientId ?? serviceOrder.proposal?.clientId
    if (!clientId) return
    const client = await this.clientRepository.findById(clientId)
    if (!client?.user?.email) return

    const latest = serviceOrder.status.at(-1)
    publishAfterCommit('Order:StatusUpdated', {
      orderId: serviceOrder.id,
      clientEmail: client.user.email,
      newStatus: latest.status,
      occurredAt: latest.createdAt,
    })
  }
}
