import prisma from '../../../../shared/database/prisma.js'

export class AssistantActionRepository {
  create(data) {
    return prisma.assistantAction.create({ data })
  }

  find(id, userId) {
    return prisma.assistantAction.findFirst({ where: { id, userId } })
  }

  listPending(userId, conversationId) {
    return prisma.assistantAction.findMany({
      where: { userId, conversationId, status: 'PENDING', expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'asc' },
    })
  }

  async decide(id, status, failure = null) {
    const { count } = await prisma.assistantAction.updateMany({
      where: { id, status: 'PENDING' },
      data: { status, failure, decidedAt: new Date() },
    })
    return count === 1
  }
}
