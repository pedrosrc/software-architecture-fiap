import prisma from '../../../../../shared/database/prisma.js'
import { Faq } from '../../domain/entities/faq.entity.js'

export class FaqRepository {
  async create(data) {
    const faq = await prisma.faq.create({ data })
    return new Faq(faq)
  }

  async findById(id) {
    const faq = await prisma.faq.findUnique({ where: { id } })
    return faq ? new Faq(faq) : null
  }

  async findAll({ status } = {}) {
    const faqs = await prisma.faq.findMany({ where: { status }, orderBy: { createdAt: 'asc' } })
    return faqs.map((faq) => new Faq(faq))
  }

  async update(id, data) {
    const faq = await prisma.faq.update({ where: { id }, data })
    return new Faq(faq)
  }

  async delete(id) {
    await prisma.faq.delete({ where: { id } })
  }
}
