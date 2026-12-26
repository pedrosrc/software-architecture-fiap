import { runInTransaction } from '../../../src/shared/database/transaction.js';
import { transactionContext } from '../../../src/shared/database/context.js';
import eventBus, { publishAfterCommit } from '../../../src/shared/events/event-bus.js';
import prisma from '../../../src/shared/database/prisma.js';

jest.mock('../../../src/shared/database/prisma.js', () => ({
  __esModule: true,
  default: { $transaction: jest.fn((work) => work({})) },
}));

describe('runInTransaction', () => {
  const listener = jest.fn();

  beforeAll(() => eventBus.on('teste', listener));

  it('publica eventos somente após o commit e reaproveita a transação ativa', async () => {
    await runInTransaction(async () => {
      await runInTransaction(async () => publishAfterCommit('teste', 1));
      expect(listener).not.toHaveBeenCalled();
    });

    expect(listener).toHaveBeenCalledWith(1);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transactionContext.getStore()).toBeUndefined();
  });

  it('descarta eventos quando há rollback', async () => {
    await expect(
      runInTransaction(async () => {
        publishAfterCommit('teste', 2);
        throw new Error('rollback');
      })
    ).rejects.toThrow('rollback');

    expect(listener).not.toHaveBeenCalled();
  });
});
