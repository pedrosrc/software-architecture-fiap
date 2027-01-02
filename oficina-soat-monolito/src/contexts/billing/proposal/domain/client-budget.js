import { currentStatus } from '../../../workshop/service_order/domain/current_status.js'
import { isBillable } from './billable-total.js'

export const billedOrders = ({ serviceOrders }) => serviceOrders.filter(isBillable)

export function isAwaitingDecision(budget) {
  const orders = billedOrders(budget)
  return (
    budget.status === 'PENDING' &&
    orders.length > 0 &&
    orders.every((order) => currentStatus(order.status) === 'WAITING_APPROVAL')
  )
}

export const toTerms = ({ total, orders }) => ({
  total,
  orders: orders
    .map(({ id, serviceIds }) => ({ id, serviceIds: [...serviceIds].sort() }))
    .sort((first, second) => first.id.localeCompare(second.id)),
})

export const termsOf = (budget) =>
  toTerms({
    total: budget.totalAmount,
    orders: billedOrders(budget).map(({ id, services }) => ({ id, serviceIds: services.map(({ serviceId }) => serviceId) })),
  })
