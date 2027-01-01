import { describeMoney } from '../describe-money.js'

const describeOrder = ({ vehicle, services }) =>
  `${services.join(', ')} no ${vehicle.make} ${vehicle.model} (${vehicle.licensePlate})`

const budgetDecision = (budgetService, { decision, summarize, observe }) => ({
  async describe({ budgetId, reason }, scope) {
    const { budget, terms } = await budgetService.review(budgetId, scope)
    return {
      params: { budgetId: budget.id, reason: reason?.trim().slice(0, 500) || null, terms },
      summary: summarize(describeMoney(budget.total), budget.orders.map(describeOrder).join('; ')),
    }
  },

  subjectOf: ({ budgetId }) => `budget:${budgetId}`,

  execute({ budgetId, reason, terms }, scope) {
    return budgetService.decide(budgetId, { decision, terms, observation: observe(reason) }, scope)
  },
})

export const budgetActions = (budgetService) => ({
  ACCEPT_BUDGET: budgetDecision(budgetService, {
    decision: 'ACCEPTED',
    summarize: (total, orders) => `Aprovar o orçamento de ${total}, autorizando ${orders}`,
    observe: () => 'Orçamento aprovado pelo cliente no assistente',
  }),
  REFUSE_BUDGET: budgetDecision(budgetService, {
    decision: 'REFUSED',
    summarize: (total, orders) => `Recusar o orçamento de ${total} e cancelar ${orders}`,
    observe: (reason) => `Orçamento recusado pelo cliente no assistente${reason ? `: ${reason}` : ''}`,
  }),
})
