import prisma from '../../../../../shared/database/prisma.js'

export class PaymentRepository {
  async create({ proposalId, amount, status, gatewayPaymentId }) {
    const data = { amount, status: status.toUpperCase(), gatewayPaymentId }
    return prisma.payment.upsert({
      where: { proposalId },
      update: data,
      create: { proposalId, ...data },
    })
  }

  async findByProposalId(proposalId) {
    return prisma.payment.findUnique({ where: { proposalId } })
  }

  async findAll() {
    return prisma.payment.findMany({ orderBy: { createdAt: 'desc' } })
  }
}
