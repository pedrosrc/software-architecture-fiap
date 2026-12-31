import { CPF } from '../../domain/value-objects/cpf.vo.js'
import { isCompleteAddress } from '../../domain/is-complete-address.js'
import { DOCUMENT_IN_USE_MESSAGE, INCOMPLETE_ADDRESS_MESSAGE } from '../../domain/constants/client.constants.js'

const CPF_CHARACTERS = /^[\d.\-\s]+$/
const PHONE_DIGITS = /^\d{10,11}$/

export class ClientProfileValidator {
  constructor(clientRepository) {
    this.clientRepository = clientRepository
  }

  async validate({ document, phone, address }) {
    const errors = []

    if (!phone) errors.push('Telefone é obrigatório')
    else if (!PHONE_DIGITS.test(phone.replace(/[()\-\s]/g, ''))) errors.push('Telefone deve ter DDD e número')

    if (address && !isCompleteAddress(address)) errors.push(INCOMPLETE_ADDRESS_MESSAGE)

    if (!document) errors.push('CPF é obrigatório')
    else if (!CPF_CHARACTERS.test(document) || !CPF.isValid(document)) errors.push('CPF inválido')
    else if (await this.clientRepository.findByDocumentAndType(document, 'CPF')) errors.push(DOCUMENT_IN_USE_MESSAGE)

    return errors
  }
}
