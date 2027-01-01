import { createHash, randomBytes } from 'node:crypto'
import prisma from '../../../../../shared/database/prisma.js'

const hashOf = (token) => createHash('sha256').update(token).digest('hex')

export class EmailChangeTokenRepository {
  async issue(userId, newEmail, lifetimeMs) {
    const token = randomBytes(32).toString('base64url')
    await prisma.emailChangeToken.deleteMany({ where: { userId } })
    await prisma.emailChangeToken.create({
      data: { userId, newEmail, tokenHash: hashOf(token), expiresAt: new Date(Date.now() + lifetimeMs) },
    })
    return token
  }

  async consume(token) {
    const stored = await prisma.emailChangeToken.findUnique({
      where: { tokenHash: hashOf(token) },
      include: { user: true },
    })
    if (!stored) return null

    const { count } = await prisma.emailChangeToken.deleteMany({
      where: { id: stored.id, expiresAt: { gt: new Date() } },
    })
    return count === 1 ? stored : null
  }
}
