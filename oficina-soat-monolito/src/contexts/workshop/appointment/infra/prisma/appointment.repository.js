import prisma from '../../../../../shared/database/prisma.js'
import { ownedByClient } from '../../../../../shared/auth/ownership.js'
import { ACTIVE_STATUSES, OCCUPYING_STATUSES } from '../../domain/constants/appointment.constants.js'

const DETAILS = {
  vehicle: { include: { client: { include: { user: true } } } },
  services: { include: { service: true } },
}

const visibleTo = (scope) => ({ vehicle: { deletedAt: null, client: { deletedAt: null }, ...ownedByClient(scope) } })

export class AppointmentRepository {
  create({ serviceIds, ...data }) {
    return prisma.appointment.create({
      data: { ...data, services: { create: serviceIds.map((serviceId) => ({ serviceId })) } },
      include: DETAILS,
    })
  }

  find(id, scope = null) {
    return prisma.appointment.findFirst({ where: { id, ...visibleTo(scope) }, include: DETAILS })
  }

  list({ status, scheduledAt }, scope = null) {
    return prisma.appointment.findMany({
      where: { ...visibleTo(scope), ...(status && { status }), ...(scheduledAt && { scheduledAt }) },
      include: DETAILS,
      orderBy: { scheduledAt: 'asc' },
    })
  }

  async lockSlot(scheduledAt) {
    await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`appointment:${scheduledAt.toISOString()}`}))`
  }

  async countBySlot(scheduledAt) {
    const groups = await prisma.appointment.groupBy({
      by: ['scheduledAt'],
      where: { ...visibleTo(null), scheduledAt, status: { in: OCCUPYING_STATUSES } },
      _count: true,
    })
    return new Map(groups.map((group) => [group.scheduledAt.getTime(), group._count]))
  }

  async hasActive(vehicleId) {
    return (await prisma.appointment.count({ where: { vehicleId, status: { in: ACTIVE_STATUSES } } })) > 0
  }

  async move(id, from, data) {
    const { count } = await prisma.appointment.updateMany({ where: { id, status: { in: from } }, data })
    return count === 1
  }

  setServiceOrder(id, serviceOrderId) {
    return prisma.appointment.update({ where: { id }, data: { serviceOrderId } })
  }

  listServices() {
    return prisma.service.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, description: true, price: true },
      orderBy: { name: 'asc' },
    })
  }
}
