import { runInTransaction } from '../database/transaction.js'

const UNRESTRICTED_ROLES = ['ADMIN', 'MECHANIC']

export function ownerScope(user) {
  if (UNRESTRICTED_ROLES.includes(user?.role)) return null
  if (!user?.id) throw new Error('Usuário autenticado ausente')
  return { userId: user.id, deletedAt: null }
}

export const ownClient = (scope) => scope ?? {}

export const ownedByClient = (scope) => (scope ? { client: scope } : {})

export function whenOwned(scope, { lock, message }, work) {
  if (!scope) return work()
  return runInTransaction(async () => {
    if (!(await lock(scope))) return { errors: [message], notFound: true }
    return work()
  })
}
