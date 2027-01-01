import prisma from '../../../../shared/database/prisma.js'
import { publishAfterCommit } from '../../../../shared/events/event-bus.js'
import { runInTransaction } from '../../../../shared/database/transaction.js'

const LINK_LIFETIME_MS = 30 * 60 * 1000
export const INVALID_EMAIL_LINK_MESSAGE = 'Link de confirmação inválido ou expirado'

export class EmailChangeService {
  constructor({ userRepository, tokenRepository }) {
    this.userRepository = userRepository
    this.tokenRepository = tokenRepository
  }

  async request(user, newEmail) {
    if (await this.userRepository.findByEmail(newEmail)) return

    const token = await this.tokenRepository.issue(user.id, newEmail, LINK_LIFETIME_MS)
    publishAfterCommit('Auth:EmailChangeRequested', { name: user.name, currentEmail: user.email, newEmail, token })
  }

  confirm(token) {
    return runInTransaction(async () => {
      const request = token && (await this.tokenRepository.consume(token))
      if (!request || request.user.status === 'INACTIVE') return false
      if (await this.userRepository.findByEmail(request.newEmail)) return false

      await this.userRepository.update(request.userId, { email: request.newEmail })
      await prisma.passwordResetToken.deleteMany({ where: { userId: request.userId } })
      return true
    })
  }
}
