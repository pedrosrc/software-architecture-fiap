import logger from '../../../../../shared/observability/logger.js'
import { FaqValidator } from '../validators/faq.validator.js'
import { answerState } from '../../domain/answer-state.js'
import { FaqStatus } from '../../domain/constants/faq.constants.js'
import { AgentFaqIndex } from '../../infra/http/agent-faq-index.client.js'
import { pick } from '../../../../../shared/domain/pick.js'
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

const ASSISTANT_UNAVAILABLE = 'O assistente está indisponível; a FAQ não foi excluída. Tente novamente.'

export class FaqService {
  constructor(faqRepository, faqIndex = new AgentFaqIndex()) {
    this.faqRepository = faqRepository
    this.faqIndex = faqIndex
  }

  async create(data) {
    try {
      const validator = new FaqValidator(data, this.faqRepository)
      const errors = await validator.validateCreate()
      if (errors.length > 0) return { errors }

      const faq = await this.faqRepository.create({ question: data.question, ...answerState(data.answer) })
      const indexed = faq.status === FaqStatus.ANSWERED ? await this.faqIndex.save(faq) : true
      return { faq, indexed }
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
      const indexed = faq.status === FaqStatus.ANSWERED ? await this.faqIndex.save(faq) : await this.faqIndex.remove(id)
      return { faq, indexed }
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

      if (!(await this.faqIndex.remove(id))) return { unavailable: true, errors: [ASSISTANT_UNAVAILABLE] }

      await this.faqRepository.delete(id)
      return {}
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: 'Internal server error' }] }
    }
  }
}
