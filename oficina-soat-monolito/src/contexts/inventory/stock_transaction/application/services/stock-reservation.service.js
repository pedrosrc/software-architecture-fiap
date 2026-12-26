import { BusinessError } from '../../../../../shared/errors/business-error.js'

export class StockReservationService {
  constructor(stockTransactionRepository, inventoryRepository) {
    this.stockTransactionRepository = stockTransactionRepository
    this.inventoryRepository = inventoryRepository
  }

  async withdraw(quantityByResource) {
    const items = Object.entries(quantityByResource)
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([resourceId, quantity]) => ({ resourceId, quantity, type: 'OUT' }))

    if (items.length === 0) return null

    for (const { resourceId, quantity } of items) {
      const withdrawn = await this.inventoryRepository.decrementIfAvailable(resourceId, quantity)
      if (!withdrawn) {
        throw new BusinessError(
          `Recurso insuficiente em estoque: recurso ${resourceId} necessário ${quantity}.`
        )
      }
    }

    const transaction = await this.stockTransactionRepository.create({ items })
    return transaction.id
  }

  async giveBack(withdrawalId) {
    if (!withdrawalId) return

    const withdrawal = await this.stockTransactionRepository.findById(withdrawalId)
    const items = [...(withdrawal?.items ?? [])]
      .sort((first, second) => first.resourceId.localeCompare(second.resourceId))
      .map(({ resourceId, quantity }) => ({ resourceId, quantity, type: 'IN' }))

    if (items.length === 0) return

    for (const { resourceId, quantity } of items) {
      await this.inventoryRepository.increment(resourceId, quantity)
    }
    await this.stockTransactionRepository.create({ items })
  }
}
