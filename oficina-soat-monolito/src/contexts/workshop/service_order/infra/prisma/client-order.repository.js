import prisma from '../../../../../shared/database/prisma.js'
import { ownedByClient } from '../../../../../shared/auth/ownership.js'

const CLIENT_VISIBLE = {
  id: true,
  description: true,
  createdAt: true,
  vehicle: { select: { licensePlate: true, make: true, model: true } },
  services: { select: { service: { select: { name: true } } } },
  status: { select: { status: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
  proposal: {
    select: {
      status: true,
      totalAmount: true,
      payment: { select: { status: true } },
      _count: { select: { serviceOrders: { where: { deletedAt: null } } } },
    },
  },
}

const ownedBy = (scope) => ({ deletedAt: null, vehicle: ownedByClient(scope) })

export class ClientOrderRepository {
  list(scope) {
    return prisma.service_Order.findMany({
      where: ownedBy(scope),
      select: CLIENT_VISIBLE,
      orderBy: { createdAt: 'desc' },
    })
  }

  find(id, scope) {
    return prisma.service_Order.findFirst({ where: { id, ...ownedBy(scope) }, select: CLIENT_VISIBLE })
  }
}
