import { isDeepStrictEqual } from 'node:util'
import { runInTransaction } from '../../../../../shared/database/transaction.js'
import { BusinessError } from '../../../../../shared/errors/business-error.js'
import { billedOrders, isAwaitingDecision, termsOf } from '../../domain/client-budget.js'

export const BUDGET_MESSAGES = {
  NOT_FOUND: 'Orçamento não encontrado',
  NOT_DECIDABLE: 'Este orçamento não está aguardando a sua decisão',
  CHANGED: 'O orçamento mudou desde que foi apresentado. Peça ao assistente para mostrar de novo',
}

export class ClientBudgetError extends BusinessError {
  constructor(errors, status) {
    super(errors)
    this.status = status
  }
}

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
