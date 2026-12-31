import bcrypt from 'bcryptjs'
import logger from '../../../../shared/observability/logger.js'
import { publishAfterCommit } from '../../../../shared/events/event-bus.js'
import { runInTransaction } from '../../../../shared/database/transaction.js'
import { rethrowConflict } from '../../../../shared/database/conflict.js'
import { LoginIdentifier } from '../domain/value-objects/login-identifier.vo.js'
import { passwordProblem } from '../domain/password-rule.js'
import { secondsUntilAllowed } from '../domain/seconds-until-allowed.js'
import { findAccount } from './find-account.js'
import {
  INVALID_IDENTIFIER_MESSAGE,
  INVALID_RESET_LINK_MESSAGE,
  LOGIN_WINDOW_MS,
  MAX_LOGIN_ATTEMPTS,
  MAX_RESET_REQUESTS,
  RESET_LINK_LIFETIME_MS,
  RESET_REQUESTED_MESSAGE,
  TOO_MANY_ATTEMPTS_MESSAGE,
  WRONG_CURRENT_PASSWORD_MESSAGE,
} from '../domain/constants/login.constants.js'

const tooManyAttempts = (retryAfter) => ({ status: 429, error: TOO_MANY_ATTEMPTS_MESSAGE, retryAfter })

export class PasswordService {
  constructor({ userRepository, clientRepository, refreshTokenRepository, resetTokenRepository, throttleRepository }) {
    this.userRepository = userRepository
    this.clientRepository = clientRepository
    this.refreshTokenRepository = refreshTokenRepository
    this.resetTokenRepository = resetTokenRepository
    this.throttleRepository = throttleRepository
  }

  async requestReset({ identifier: input }) {
    const identifier = LoginIdentifier.parse(input)
    if (!identifier) return { status: 400, error: INVALID_IDENTIFIER_MESSAGE }

    const retryAfter = await secondsUntilAllowed(this.throttleRepository, `reset:${identifier.throttleSubject}`, {
      limit: MAX_RESET_REQUESTS,
      windowMs: LOGIN_WINDOW_MS,
    })
    if (retryAfter > 0) return tooManyAttempts(retryAfter)

    this.sendResetLink(identifier).catch((error) =>
      logger.error({ err: error }, 'Falha ao emitir o link de redefinição de senha')
    )
    return { status: 202, data: { message: RESET_REQUESTED_MESSAGE } }
  }

  async sendResetLink(identifier) {
    const { user, clientRemoved } = await findAccount(identifier, {
      userRepository: this.userRepository,
      clientRepository: this.clientRepository,
    })
    if (!user || user.status === 'INACTIVE' || clientRemoved) return

    const token = await this.resetTokenRepository.issue(user.id, RESET_LINK_LIFETIME_MS)
    publishAfterCommit('Auth:PasswordResetRequested', { email: user.email, name: user.name, token })
  }

  async reset({ token, password }) {
    if (!token) return { status: 400, error: INVALID_RESET_LINK_MESSAGE }
    const problem = passwordProblem(password)
    if (problem) return { status: 400, error: problem }

    try {
      const user = await runInTransaction(async () => {
        const owner = await this.resetTokenRepository.consume(token)
        if (!owner || owner.status === 'INACTIVE') return null
        return this.userRepository.update(owner.id, { password })
      })
      if (!user) return { status: 400, error: INVALID_RESET_LINK_MESSAGE }

      await this.unlockLogin(user)
      return { status: 204 }
    } catch (error) {
      rethrowConflict(error)
      logger.error({ err: error }, 'Falha ao redefinir a senha')
      return { status: 500, error: 'Internal server error' }
    }
  }

  async change(currentUser, { currentPassword, newPassword }) {
    if (!currentPassword) return { status: 400, error: 'Informe a senha atual' }
    const problem = passwordProblem(newPassword)
    if (problem) return { status: 400, error: problem }

    const subject = `change:${currentUser.id}`
    const retryAfter = await secondsUntilAllowed(this.throttleRepository, subject, {
      limit: MAX_LOGIN_ATTEMPTS,
      windowMs: LOGIN_WINDOW_MS,
    })
    if (retryAfter > 0) return tooManyAttempts(retryAfter)

    if (!(await bcrypt.compare(currentPassword, currentUser.password))) {
      return { status: 400, error: WRONG_CURRENT_PASSWORD_MESSAGE }
    }

    const user = await this.userRepository.update(currentUser.id, { password: newPassword })
    await this.throttleRepository.clear(subject, LOGIN_WINDOW_MS)
    const { token, refreshToken } = await this.refreshTokenRepository.regenerateRefreshToken({ user })
    return { status: 200, data: { access_token: token, refresh_token: refreshToken } }
  }

  async unlockLogin(user) {
    const client = await this.clientRepository.findByUserId(user.id)
    const identifiers = [new LoginIdentifier('email', user.email)]
    if (client?.documentType === 'CPF') identifiers.push(new LoginIdentifier('cpf', client.document))

    for (const { throttleSubject } of identifiers) {
      await this.throttleRepository.clear(throttleSubject, LOGIN_WINDOW_MS)
    }
  }
}
