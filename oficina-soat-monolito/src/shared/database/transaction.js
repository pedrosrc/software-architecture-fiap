import prisma from './prisma.js'
import { transactionContext } from './context.js'
import { isTransactionConflict, TransactionConflictError } from './conflict.js'
import logger from '../observability/logger.js'

const TRANSACTION_LIMITS = { maxWait: 10000, timeout: 20000 }
const MAX_ATTEMPTS = 4
const RETRY_DELAY_MS = 25

const pause = (attempt) =>
  new Promise((resolve) => setTimeout(resolve, attempt * RETRY_DELAY_MS + Math.random() * RETRY_DELAY_MS))

async function attemptTransaction(work) {
  const afterCommitCallbacks = []
  const result = await prisma.$transaction(
    (transaction) => transactionContext.run({ transaction, afterCommitCallbacks }, work),
    TRANSACTION_LIMITS
  )
  return { result, afterCommitCallbacks }
}

async function commitWithRetry(work) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await attemptTransaction(work)
    } catch (error) {
      if (!isTransactionConflict(error)) throw error
      if (attempt === MAX_ATTEMPTS) throw new TransactionConflictError(error)
      logger.warn({ attempt }, 'Conflito de concorrência; repetindo a transação')
      await pause(attempt)
    }
  }
}

export async function runInTransaction(work) {
  if (transactionContext.getStore()) return work()

  const { result, afterCommitCallbacks } = await commitWithRetry(work)
  afterCommitCallbacks.forEach((callback) => callback())
  return result
}
