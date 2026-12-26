import { StockReservationService } from '../../../../../src/contexts/inventory/stock_transaction/application/services/stock-reservation.service.js';

describe('StockReservationService', () => {
  let transactions;
  let inventory;
  let service;

  beforeEach(() => {
    transactions = { create: jest.fn().mockResolvedValue({ id: 'tx1' }), findById: jest.fn() };
    inventory = { decrementIfAvailable: jest.fn().mockResolvedValue(true), increment: jest.fn() };
    service = new StockReservationService(transactions, inventory);
  });

  it('baixa em ordem determinística e registra a transação', async () => {
    expect(await service.withdraw({ b: 1, a: 2 })).toBe('tx1');

    expect(inventory.decrementIfAvailable.mock.calls).toEqual([['a', 2], ['b', 1]]);
  });

  it('não cria transação sem recursos', async () => {
    expect(await service.withdraw({})).toBeNull();
    expect(transactions.create).not.toHaveBeenCalled();
  });

  it('lança erro de negócio sem estoque suficiente', async () => {
    inventory.decrementIfAvailable.mockResolvedValue(false);

    await expect(service.withdraw({ a: 2 })).rejects.toThrow('Recurso insuficiente em estoque');
    expect(transactions.create).not.toHaveBeenCalled();
  });

  it('devolve exatamente o que foi baixado', async () => {
    transactions.findById.mockResolvedValue({ items: [{ resourceId: 'a', quantity: 2, type: 'OUT' }] });

    await service.giveBack('tx1');

    expect(inventory.increment).toHaveBeenCalledWith('a', 2);
    expect(transactions.create).toHaveBeenCalledWith({ items: [{ resourceId: 'a', quantity: 2, type: 'IN' }] });
  });

  it.each([null, 'tx1'])('não devolve nada para a baixa %p sem itens', async (withdrawalId) => {
    transactions.findById.mockResolvedValue(null);

    await service.giveBack(withdrawalId);

    expect(inventory.increment).not.toHaveBeenCalled();
  });
});
