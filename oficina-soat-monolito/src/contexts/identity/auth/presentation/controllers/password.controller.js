import logger from '../../../../../shared/observability/logger.js'
import { rethrowConflict } from '../../../../../shared/database/conflict.js'
import { PasswordService } from '../../application/password.service.js'
import { UserRepository } from '../../infra/prisma/user.repository.js'
import { RefreshTokenRepository } from '../../infra/prisma/refresh-token.repository.js'
import { PasswordResetTokenRepository } from '../../infra/prisma/password-reset-token.repository.js'
import { LoginThrottleRepository } from '../../infra/prisma/login-throttle.repository.js'
import { ClientRepository } from '../../../client/infra/prisma/client.repository.js'

const passwordService = new PasswordService({
  userRepository: new UserRepository(),
  clientRepository: new ClientRepository(),
  refreshTokenRepository: new RefreshTokenRepository(),
  resetTokenRepository: new PasswordResetTokenRepository(),
  throttleRepository: new LoginThrottleRepository(),
})

async function respond(res, work) {
  try {
    const { status, error, data, retryAfter } = await work()
    if (retryAfter) res.set('Retry-After', String(retryAfter))
    if (error) return res.status(status).json({ error })
    if (!data) return res.sendStatus(status)
    return res.status(status).json(data)
  } catch (error) {
    rethrowConflict(error)
    logger.error(error)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

export class PasswordController {
  static forgot(req, res) {
    return respond(res, () => passwordService.requestReset(req.body))
  }

  static reset(req, res) {
    return respond(res, () => passwordService.reset(req.body))
  }

  static change(req, res) {
    return respond(res, () => passwordService.change(req.user, req.body))
  }
}
