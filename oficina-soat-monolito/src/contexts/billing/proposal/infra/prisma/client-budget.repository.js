import prisma from '../../../../../shared/database/prisma.js'
import { ownedByClient } from '../../../../../shared/auth/ownership.js'

const CLIENT_VISIBLE = {
  id: true,
  status: true,
  totalAmount: true,
  serviceOrders: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      description: true,
      deletedAt: true,
      status: { select: { status: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
      vehicle: { select: { licensePlate: true, make: true, model: true } },
      services: { select: { serviceId: true, service: { select: { name: true } } } },
    },
  },
}

export class ClientBudgetRepository {
  list(scope) {
    return prisma.proposal.findMany({
      where: ownedByClient(scope),
      select: CLIENT_VISIBLE,
      orderBy: { createdAt: 'desc' },
    })
  }

  find(id, scope) {
    return prisma.proposal.findFirst({ where: { id, ...ownedByClient(scope) }, select: CLIENT_VISIBLE })
  }
}
