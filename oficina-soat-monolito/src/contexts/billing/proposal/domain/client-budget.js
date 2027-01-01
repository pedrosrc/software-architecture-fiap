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

export const termsOf = (budget) => ({
  total: budget.totalAmount,
  orders: billedOrders(budget)
    .map(({ id, services }) => ({ id, serviceIds: services.map(({ serviceId }) => serviceId).sort() }))
    .sort((first, second) => first.id.localeCompare(second.id)),
})
