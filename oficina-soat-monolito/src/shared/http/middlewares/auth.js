import { verifyToken } from '../../auth/jwt.service.js'
import logger from '../../observability/logger.js'
import { UserRepository } from '../../../contexts/identity/auth/infra/prisma/user.repository.js'

const userRepository = new UserRepository()

const issuedBeforePasswordChange = ({ iat }, { passwordChangedAt }) =>
  Boolean(passwordChangedAt) && iat < Math.floor(passwordChangedAt.getTime() / 1000)

const authenticate = (tokenType) => async (req, res, next) => {
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token missing or invalid' })
  }

  const token = authHeader.split(' ')[1]

  try {
    const decoded = verifyToken(token)
    if (decoded.type !== tokenType) {
      return res.status(401).json({ error: 'Invalid token' })
    }
    const user = await userRepository.findById(decoded.id)
    if (!user || user.status === 'INACTIVE') {
      return res.status(401).json({ error: 'Invalid user' })
    }
    if (issuedBeforePasswordChange(decoded, user)) {
      return res.status(401).json({ error: 'Invalid token' })
    }
    req.user = user
    req.token = decoded
    next()
  } catch (error) {
    logger.warn({ err: error }, 'Falha de autenticação')
    return res.status(401).json({ error: 'Invalid token' })
  }
}

export const authMiddleware = authenticate('access')
export const delegatedAssistantAuth = authenticate('assistant')

export const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' })
    }
    next()
  }
}
