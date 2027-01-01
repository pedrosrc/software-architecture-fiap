import { currentStatus } from '../domain/current_status.js'
import { finishedStatuses } from '../domain/constants/service_order.constants.js'

const present = ({ id, description, createdAt, vehicle, services, status, proposal }) => ({
  id,
  description,
  openedAt: createdAt,
  status: currentStatus(status),
  vehicle,
  services: services.map(({ service }) => service.name),
  budget: proposal && {
    status: proposal.status,
    total: proposal.totalAmount,
    orderCount: proposal._count.serviceOrders,
    paymentStatus: proposal.payment?.status ?? null,
  },
})

const isClosed = ({ status }) => Number(finishedStatuses.includes(status))

export class ClientOrderQuery {
  constructor(clientOrderRepository) {
    this.clientOrderRepository = clientOrderRepository
  }

  async list(scope) {
    const orders = await this.clientOrderRepository.list(scope)
    return orders.map(present).sort((first, second) => isClosed(first) - isClosed(second))
  }

  async get(id, scope) {
    const order = await this.clientOrderRepository.find(id, scope)
    if (!order) return null
    return { ...present(order), history: order.status.map(({ status, createdAt }) => ({ status, at: createdAt })) }
  }
}
