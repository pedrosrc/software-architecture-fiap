import { CPF } from '../../client/domain/value-objects/cpf.vo.js'
import { generateToken } from '../../../../shared/auth/jwt.service.js'
import logger from '../../../../shared/observability/logger.js'

export class CpfAuthService {
  constructor(clientRepository) {
    this.clientRepository = clientRepository
  }

  async authenticate(dataForm) {
    try {
      const { cpf } = dataForm || {}
      if (typeof cpf !== 'string' || !CPF.isValid(cpf)) {
        return { status: 400, error: 'CPF inválido ou mal formatado' }
      }

      const document = CPF.clean(cpf)
      const client = await this.clientRepository.findByDocument(document)
      if (!client || client.documentType !== 'CPF') {
        return { status: 400, error: 'Cliente não encontrado' }
      }

      if (client.deletedAt || client.user.status !== 'ACTIVE') {
        return { status: 403, error: 'Cliente inativo' }
      }

      const token = generateToken({
        id: client.user.id,
        type: 'access',
        cpf: document,
        status: client.user.status,
      })
      return { status: 200, data: { token } }
    } catch (error) {
      logger.error({ err: error }, 'Falha na autenticação por CPF')
      return { status: 500, error: 'Internal server error' }
    }
  }
}
