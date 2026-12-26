import { isTransactionConflict, rethrowConflict, TransactionConflictError } from '../../../src/shared/database/conflict.js'
import { runInTransaction } from '../../../src/shared/database/transaction.js'
import { publishAfterCommit } from '../../../src/shared/events/event-bus.js'
import eventBus from '../../../src/shared/events/event-bus.js'
import prisma from '../../../src/shared/database/prisma.js'

jest.mock('../../../src/shared/database/prisma.js', () => ({
  __esModule: true,
  default: { $transaction: jest.fn((work) => work({})) },
}))

const deadlock = () => Object.assign(new Error('deadlock'), { code: 'P2034' })

describe('conflito de transação', () => {
  it.each([
    [deadlock(), true],
    [{ code: 'P2010', meta: { code: '40P01' } }, true],
    [{ code: 'P2010', meta: { code: '40001' } }, true],
    [{ code: 'P2010', meta: { code: '23505' } }, false],
    [{ name: 'PrismaClientUnknownRequestError', message: 'code: "40P01"' }, true],
    [{ code: 'P2002' }, false],
    [new Error('deadlock detected'), false],
  ])('classifica %o', (error, expected) => {
    expect(isTransactionConflict(error)).toBe(expected)
  })

  it('relança somente conflitos', () => {
    expect(() => rethrowConflict(new Error('x'))).not.toThrow()
    expect(() => rethrowConflict(deadlock())).toThrow('deadlock')
  })

  describe('runInTransaction', () => {
    let published

    beforeEach(() => {
      prisma.$transaction.mockClear()
      published = []
      eventBus.removeAllListeners()
      eventBus.on('evento', (value) => published.push(value))
    })

    it('repete e emite o evento uma única vez', async () => {
      let attempts = 0

      const result = await runInTransaction(async () => {
        attempts++
        publishAfterCommit('evento', attempts)
        if (attempts < 3) throw deadlock()
        return 'ok'
      })

      expect(result).toBe('ok')
      expect(published).toEqual([3])
    })

    it('desiste com 503 depois de quatro tentativas, sem eventos', async () => {
      const work = jest.fn(async () => {
        publishAfterCommit('evento', 1)
        throw deadlock()
      })

      await expect(runInTransaction(work)).rejects.toBeInstanceOf(TransactionConflictError)

      expect(work).toHaveBeenCalledTimes(4)
      expect(published).toEqual([])
    })

    it('não repete outros erros nem transações internas', async () => {
      await expect(runInTransaction(async () => { throw new Error('x') })).rejects.toThrow('x')
      expect(prisma.$transaction).toHaveBeenCalledTimes(1)

      const inner = jest.fn(async () => { throw deadlock() })
      await expect(runInTransaction(() => runInTransaction(inner))).rejects.toBeInstanceOf(TransactionConflictError)
      expect(prisma.$transaction).toHaveBeenCalledTimes(5)
    })
  })
})
