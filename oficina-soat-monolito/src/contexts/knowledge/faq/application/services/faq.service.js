import logger from '../../../../../shared/observability/logger.js'
import { FaqValidator } from '../validators/faq.validator.js'
import { answerState } from '../../domain/answer-state.js'
import { pick } from '../../../../../shared/domain/pick.js'
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

export class FaqService {
  constructor(faqRepository) {
    this.faqRepository = faqRepository
  }

  async create(data) {
    try {
      const validator = new FaqValidator(data, this.faqRepository)
      const errors = await validator.validateCreate()
      if (errors.length > 0) return { errors }

      const faq = await this.faqRepository.create({ question: data.question, ...answerState(data.answer) })
      return { faq }
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: 'Internal server error' }] }
    }
  }

  async get(id) {
    try {
      const faq = await this.faqRepository.findById(id)
      if (!faq) return { errors: ['FAQ não encontrada'] }
      return { faq }
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: 'Internal server error' }] }
    }
  }

  async list(filters) {
    try {
      const validator = new FaqValidator(filters, this.faqRepository)
      const errors = await validator.validateList()
      if (errors.length > 0) return { errors }

      const faqs = await this.faqRepository.findAll(pick(filters, ['status']))
      return { faqs }
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: 'Internal server error' }] }
    }
  }

  async update(id, data) {
    try {
      const validator = new FaqValidator(data, this.faqRepository)
      const errors = await validator.validateUpdate(id)
      if (errors.length > 0) return { errors }

      const answerChanges = data.answer === undefined ? {} : answerState(data.answer)
      const faq = await this.faqRepository.update(id, { ...pick(data, ['question']), ...answerChanges })
      return { faq }
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: 'Internal server error' }] }
    }
  }

  async delete(id) {
    try {
      const validator = new FaqValidator({}, this.faqRepository)
      const errors = await validator.validateDelete(id)
      if (errors.length > 0) return { errors }

      await this.faqRepository.delete(id)
      return {}
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: 'Internal server error' }] }
    }
  }
}
