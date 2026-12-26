const CONFLICT_SQL_STATES = ['40P01', '40001']
const CONFLICT_MESSAGE = /40P01|40001|deadlock detected|could not serialize access/

export class TransactionConflictError extends Error {
  constructor(cause) {
    super('Conflito de concorrência; tente novamente', { cause })
    this.name = 'TransactionConflictError'
    this.status = 503
    this.expose = true
  }
}

export function isTransactionConflict(error) {
  if (error instanceof TransactionConflictError || error?.code === 'P2034') return true
  if (error?.code === 'P2010') return CONFLICT_SQL_STATES.includes(error.meta?.code)
  return error?.name === 'PrismaClientUnknownRequestError' && CONFLICT_MESSAGE.test(error.message)
}

export function rethrowConflict(error) {
  if (isTransactionConflict(error)) throw error
}
