import { PrismaClient } from '../../../prisma/generated/prisma/index.js'
import { transactionContext } from './context.js'

const client = new PrismaClient()

const prisma = new Proxy(client, {
  get(target, property) {
    const transaction = transactionContext.getStore()?.transaction
    if (transaction && property === '$transaction') {
      return (work) => work(transaction)
    }
    const source = transaction ?? target
    const value = source[property]
    return typeof value === 'function' ? value.bind(source) : value
  },
})

export default prisma
