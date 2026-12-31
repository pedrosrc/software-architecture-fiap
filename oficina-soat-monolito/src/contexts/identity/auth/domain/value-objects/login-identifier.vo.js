import { CPF } from '../../../client/domain/value-objects/cpf.vo.js'
import { normalizeEmail } from '../../../../../shared/domain/normalize-email.js'

const MAXIMUM_LENGTH = 254
const CPF_CHARACTERS = /^[\d.\-\s]+$/

export class LoginIdentifier {
  constructor(type, value) {
    this.type = type
    this.value = value
  }

  static parse(input) {
    if (typeof input !== 'string' || input.length > MAXIMUM_LENGTH) return null
    if (input.includes('@')) return new LoginIdentifier('email', input)
    if (!CPF_CHARACTERS.test(input) || !CPF.isValid(input)) return null
    return new LoginIdentifier('cpf', CPF.clean(input))
  }

  get isCpf() {
    return this.type === 'cpf'
  }

  get throttleSubject() {
    return `${this.type}:${this.isCpf ? this.value : normalizeEmail(this.value)}`
  }
}
