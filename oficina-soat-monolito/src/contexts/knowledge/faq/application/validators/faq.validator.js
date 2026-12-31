import { faqStatuses } from '../../domain/constants/faq.constants.js'

const READ_ONLY_FIELDS = ['id', 'status', 'createdAt', 'updatedAt']

const isBlank = (value) => typeof value !== 'string' || value.trim() === ''

export class FaqValidator {
  constructor(data, faqRepository) {
    this.data = data || {}
    this.faqRepository = faqRepository
    this.errors = []
  }

  validateWritableFields() {
    const sent = READ_ONLY_FIELDS.filter((field) => this.data[field] !== undefined)
    if (sent.length > 0) this.errors.push(`Não é possível definir ${sent.join(', ')} da FAQ.`)

    const { answer } = this.data
    if (answer !== undefined && answer !== null && typeof answer !== 'string') {
      this.errors.push('Resposta deve ser uma string ou null.')
    }
  }

  async validateExists(id) {
    const faq = await this.faqRepository.findById(id)
    if (!faq) this.errors.push('FAQ não encontrada')
  }

  async validateCreate() {
    this.validateWritableFields()
    if (isBlank(this.data.question)) {
      this.errors.push('Pergunta é obrigatória e deve ser uma string não vazia.')
    }
    return this.errors
  }

  async validateUpdate(id) {
    this.validateWritableFields()
    if (this.data.question !== undefined && isBlank(this.data.question)) {
      this.errors.push('Pergunta deve ser uma string não vazia.')
    }
    if (this.errors.length === 0) await this.validateExists(id)
    return this.errors
  }

  async validateDelete(id) {
    await this.validateExists(id)
    return this.errors
  }

  async validateList() {
    const { status } = this.data
    if (status !== undefined && !faqStatuses.includes(status)) {
      this.errors.push(`status deve ser um dos valores: ${faqStatuses.join(', ')}.`)
    }
    return this.errors
  }
}
