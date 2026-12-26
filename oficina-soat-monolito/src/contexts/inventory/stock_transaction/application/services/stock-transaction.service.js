import { StockTransactionValidator } from "../validators/stock-transaction.validator.js";
import { runInTransaction } from "../../../../../shared/database/transaction.js";
import { BusinessError } from "../../../../../shared/errors/business-error.js";
import logger from "../../../../../shared/observability/logger.js";
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

export class StockTransactionService {
  constructor(stockTransactionService, inventoryRepository, resourceRepository) {
    this.stockTransactionService = stockTransactionService;
    this.inventoryRepository = inventoryRepository;
    this.resourceRepository = resourceRepository;
  }

  async create(data){
    try {
      const validator = new StockTransactionValidator(data, this.stockTransactionService, this.inventoryRepository, this.resourceRepository);
      const errors = await validator.validateCreate(data);

      if (errors?.length > 0) {
        return { errors };
      }
      const stockTransaction = await runInTransaction(async () => {
        const created = await this.stockTransactionService.create(data);
        for (const item of data.items) {
          await this.applyMovement(item);
        }
        return created;
      });
      return { stockTransaction };
    } catch (error) {
      rethrowConflict(error)
      if (error instanceof BusinessError) return { errors: error.errors };
      logger.error({ err: error }, 'Falha ao criar transação de estoque');
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async applyMovement({ resourceId, quantity, type }) {
    if (type === 'IN') {
      await this.inventoryRepository.increment(resourceId, quantity);
      return;
    }
    const withdrawn = await this.inventoryRepository.decrementIfAvailable(resourceId, quantity);
    if (!withdrawn) {
      throw new BusinessError(`Quantidade insuficiente em estoque para o recurso com id ${resourceId}`);
    }
  }

  async revertMovement({ resourceId, quantity, type }) {
    if (type === 'IN') {
      await this.inventoryRepository.decrementToZeroFloor(resourceId, quantity);
      return;
    }
    await this.inventoryRepository.increment(resourceId, quantity);
  }

  async list(){
    try {
      const stockTransactions = await this.stockTransactionService.findAll();
      return { stockTransactions };
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async get(id){
    try {
      const validator = new StockTransactionValidator({}, this.stockTransactionService, this.inventoryRepository, this.resourceRepository);
      const errors = await validator.validateGet(id);

      if (errors?.length > 0) {
        return { errors };
      }

      const stockTransaction = await this.stockTransactionService.findById(id);
      if (!stockTransaction) {
        return { errors: ["Transação de estoque não encontrada"] };
      }
      return { stockTransaction };
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async delete(id){
    try {
      const validator = new StockTransactionValidator({}, this.stockTransactionService, this.inventoryRepository, this.resourceRepository);
      const errors = await validator.validateDelete(id);
      if (errors?.length > 0) {
        return { errors };
      }

      await runInTransaction(async () => {
        await this.stockTransactionService.softDelete(id);

        const stockTransaction = await this.stockTransactionService.findById(id);
        for (const item of stockTransaction?.items ?? []) {
          await this.revertMovement(item);
        }
      });

      return { errors }
    } catch (error) {
      rethrowConflict(error)
      logger.error({ err: error }, 'Falha ao excluir transação de estoque')
      return { errors: [{ error: "Internal server error" }] };
    }
  }
}
