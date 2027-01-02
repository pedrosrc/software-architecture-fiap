import { isDeepStrictEqual } from 'node:util'
import { runInTransaction } from '../../../../../shared/database/transaction.js'
import { BusinessError } from '../../../../../shared/errors/business-error.js'
import { billedOrders, isAwaitingDecision, termsOf, toTerms } from '../../domain/client-budget.js'

export const BUDGET_MESSAGES = {
  NOT_FOUND: 'Orçamento não encontrado',
  NOT_DECIDABLE: 'Este orçamento não está aguardando a sua decisão',
  CHANGED: 'O orçamento mudou desde que foi apresentado. Confira os valores atuais antes de decidir',
  INVALID_DECISION: 'Informe a decisão (ACCEPTED ou REFUSED), o total e as ordens do orçamento apresentado',
}

export class ClientBudgetError extends BusinessError {
  constructor(errors, status) {
    super(errors)
    this.status = status
  }
}

const PORTAL_OBSERVATIONS = {
  ACCEPTED: () => 'Orçamento aprovado pelo cliente no portal',
  REFUSED: (reason) => `Orçamento recusado pelo cliente no portal${reason ? `: ${reason}` : ''}`,
}

const isPresentedTerms = ({ total, orders }) =>
  Number.isFinite(total) && Array.isArray(orders) && orders.every((order) => order.id && Array.isArray(order.serviceIds))

const present = (budget) => ({
  id: budget.id,
  status: budget.status,
  total: budget.totalAmount,
  awaitingDecision: isAwaitingDecision(budget),
  orders: billedOrders(budget).map(({ description, vehicle, services }) => ({
    description,
    vehicle,
    services: services.map(({ service }) => service.name),
  })),
})

export class ClientBudgetService {
  constructor({ clientBudgetRepository, proposalRepository, proposalService }) {
    this.clientBudgetRepository = clientBudgetRepository
    this.proposalRepository = proposalRepository
    this.proposalService = proposalService
  }

  async list(scope) {
    return (await this.clientBudgetRepository.list(scope)).map(present)
  }

  async review(id, scope) {
    const budget = await this.requireDecidable(id, scope)
    return { budget: present(budget), terms: termsOf(budget) }
  }

  decide(id, { decision, terms, observation }, scope) {
    return runInTransaction(async () => {
      await this.require(id, scope)
      await this.proposalRepository.lockWithServiceOrders([id])
      const budget = await this.requireDecidable(id, scope)
      if (!isDeepStrictEqual(termsOf(budget), terms)) throw new ClientBudgetError(BUDGET_MESSAGES.CHANGED, 409)

      const { errors } = await this.proposalService.updateStatus(id, { status: decision, observation })
      if (!errors) return
      if (errors.every((error) => typeof error === 'string')) throw new ClientBudgetError(errors, 409)
      throw new Error('Falha ao registrar a decisão do orçamento')
    })
  }

  async decideAsShown(id, { status, total, orders, reason }, scope) {
    if (!Object.hasOwn(PORTAL_OBSERVATIONS, status ?? '') || !isPresentedTerms({ total, orders })) {
      throw new ClientBudgetError(BUDGET_MESSAGES.INVALID_DECISION, 400)
    }
    const observation = PORTAL_OBSERVATIONS[status](reason?.trim().slice(0, 500))
    await this.decide(id, { decision: status, terms: toTerms({ total, orders }), observation }, scope)
  }

  async require(id, scope) {
    const budget = await this.clientBudgetRepository.find(id, scope)
    if (!budget) throw new ClientBudgetError(BUDGET_MESSAGES.NOT_FOUND, 404)
    return budget
  }

  async requireDecidable(id, scope) {
    const budget = await this.require(id, scope)
    if (!isAwaitingDecision(budget)) throw new ClientBudgetError(BUDGET_MESSAGES.NOT_DECIDABLE, 409)
    return budget
  }
}
