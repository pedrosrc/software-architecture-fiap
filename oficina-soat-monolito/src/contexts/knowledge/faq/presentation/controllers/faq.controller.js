import logger from '../../../../../shared/observability/logger.js'
import { FaqService } from '../../application/services/faq.service.js'
import { FaqRepository } from '../../infra/prisma/faq.repository.js'
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

const faqService = new FaqService(new FaqRepository())

const present = (faq, indexed) => (indexed === false ? { ...faq, indexed } : faq)

export class FaqController {
  static async create(req, res) {
    try {
      const { errors, faq, indexed } = await faqService.create(req.body)
      if (errors) return res.status(400).json({ error: errors })
      return res.status(201).json(present(faq, indexed))
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' })
    }
  }

  static async get(req, res) {
    try {
      const { errors, faq } = await faqService.get(req.params.id)
      if (errors) return res.status(404).json({ error: errors })
      return res.status(200).json(faq)
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' })
    }
  }

  static async list(req, res) {
    try {
      const { errors, faqs } = await faqService.list(req.query)
      if (errors) return res.status(400).json({ error: errors })
      return res.status(200).json(faqs)
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' })
    }
  }

  static async update(req, res) {
    try {
      const { errors, faq, indexed } = await faqService.update(req.params.id, req.body)
      if (errors) return res.status(400).json({ error: errors })
      return res.status(200).json(present(faq, indexed))
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' })
    }
  }

  static async delete(req, res) {
    try {
      const { errors, unavailable } = await faqService.delete(req.params.id)
      if (errors) return res.status(unavailable ? 503 : 400).json({ error: errors })
      return res.sendStatus(204)
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' })
    }
  }
}
