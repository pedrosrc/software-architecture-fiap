import { EmailChangeService } from './application/email-change.service.js'
import { EmailChangeTokenRepository } from './infra/prisma/email-change-token.repository.js'
import { UserRepository } from './infra/prisma/user.repository.js'

export const createEmailChangeService = () =>
  new EmailChangeService({ userRepository: new UserRepository(), tokenRepository: new EmailChangeTokenRepository() })
