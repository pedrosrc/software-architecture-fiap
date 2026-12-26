import { currentStatus } from '../../../workshop/service_order/domain/current_status.js'

const PERFORMED_STATUSES = ['FINISHED', 'DELIVERED']

export function isBillable(serviceOrder) {
  const status = currentStatus(serviceOrder.status)
  if (status === 'CANCELLED') return false
  return !serviceOrder.deletedAt || PERFORMED_STATUSES.includes(status)
}

export const roundToCents = (amount) => Math.round(amount * 100) / 100

export function billableTotal(serviceOrders) {
  return roundToCents(
    serviceOrders.filter(isBillable).reduce((total, order) => total + (order.quotedAmount ?? 0), 0)
  )
}

export const quoteOf = (serviceLinks) =>
  roundToCents((serviceLinks ?? []).reduce((total, link) => total + (link.service?.price || 0), 0))
