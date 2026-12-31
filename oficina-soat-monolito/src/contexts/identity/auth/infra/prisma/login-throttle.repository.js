import { createHash } from 'node:crypto'
import prisma from '../../../../../shared/database/prisma.js'

const hashOf = (subject) => createHash('sha256').update(subject).digest('hex')

export class LoginThrottleRepository {
  async registerAttempt(subject, windowMs, now = new Date()) {
    const startedAt = now.toISOString()
    const expiredBefore = new Date(now.getTime() - windowMs).toISOString()

    const [row] = await prisma.$queryRaw`
      INSERT INTO "LoginThrottle" AS throttle ("key", "attempts", "windowStartedAt")
      VALUES (${hashOf(subject)}, 1, ${startedAt}::timestamptz AT TIME ZONE 'UTC')
      ON CONFLICT ("key") DO UPDATE SET
        "attempts" = CASE
          WHEN throttle."windowStartedAt" <= ${expiredBefore}::timestamptz AT TIME ZONE 'UTC' THEN 1
          ELSE throttle."attempts" + 1
        END,
        "windowStartedAt" = CASE
          WHEN throttle."windowStartedAt" <= ${expiredBefore}::timestamptz AT TIME ZONE 'UTC' THEN EXCLUDED."windowStartedAt"
          ELSE throttle."windowStartedAt"
        END
      RETURNING "attempts", "windowStartedAt"`

    return row
  }

  async clear(subject, windowMs, now = new Date()) {
    await prisma.loginThrottle.deleteMany({
      where: { OR: [{ key: hashOf(subject) }, { windowStartedAt: { lte: new Date(now.getTime() - windowMs) } }] },
    })
  }
}
