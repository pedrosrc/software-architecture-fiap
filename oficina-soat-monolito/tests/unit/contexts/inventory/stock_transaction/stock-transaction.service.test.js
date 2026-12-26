import { StockTransactionService } from '../../../../../src/contexts/inventory/stock_transaction/application/services/stock-transaction.service.js';
import { StockTransactionValidator } from "../../../../../src/contexts/inventory/stock_transaction/application/validators/stock-transaction.validator.js";

jest.mock("../../../../../src/contexts/inventory/stock_transaction/application/validators/stock-transaction.validator.js");
jest.mock('../../../../../src/shared/database/transaction.js', () => ({
  runInTransaction: (work) => work(),
}));

const mockStockTransactionRepo = {
  create: jest.fn(),
  findAll: jest.fn(),
  findById: jest.fn(),
  softDelete: jest.fn()
};

const mockInventoryRepository = {
  increment: jest.fn(),
  decrementIfAvailable: jest.fn(),
  decrementToZeroFloor: jest.fn()
};

const mockResourceRepository = {
  findById: jest.fn()
};

describe('StockTransactionService', () => {
  let stockTransactionService;

  beforeEach(() => {
    stockTransactionService = new StockTransactionService(
      mockStockTransactionRepo,
      mockInventoryRepository,
      mockResourceRepository
    );

    jest.clearAllMocks();
  });

  describe('create', () => {
    const withItem = (type, quantity) => ({ items: [{ resourceId: 'resource-1', quantity, type }] });
    const validatorReturning = (errors) => StockTransactionValidator.mockImplementation(() => ({
      validateCreate: jest.fn().mockResolvedValue(errors)
    }));

    it('deve criar transaction com item IN e incrementar o inventory', async () => {
      const mockData = withItem('IN', 10);
      const mockTransaction = { id: '1', items: mockData.items };
      validatorReturning([]);
      mockStockTransactionRepo.create.mockResolvedValue(mockTransaction);

      const result = await stockTransactionService.create(mockData);

      expect(mockStockTransactionRepo.create).toHaveBeenCalledWith(mockData);
      expect(mockInventoryRepository.increment).toHaveBeenCalledWith('resource-1', 10);
      expect(result).toEqual({ stockTransaction: mockTransaction });
    });

    it('deve criar transaction com item OUT e decrementar de forma condicional', async () => {
      validatorReturning([]);
      mockStockTransactionRepo.create.mockResolvedValue({ id: '1' });
      mockInventoryRepository.decrementIfAvailable.mockResolvedValue(true);

      const result = await stockTransactionService.create(withItem('OUT', 5));

      expect(mockInventoryRepository.decrementIfAvailable).toHaveBeenCalledWith('resource-1', 5);
      expect(result).toEqual({ stockTransaction: { id: '1' } });
    });

    it('deve rejeitar item OUT quando não há saldo suficiente', async () => {
      validatorReturning([]);
      mockStockTransactionRepo.create.mockResolvedValue({ id: '1' });
      mockInventoryRepository.decrementIfAvailable.mockResolvedValue(false);

      const result = await stockTransactionService.create(withItem('OUT', 15));

      expect(result).toEqual({
        errors: ['Quantidade insuficiente em estoque para o recurso com id resource-1']
      });
    });

    it('deve retornar erros de validação quando errors existe e tem length > 0', async () => {
      const mockData = { items: [] };
      const validationErrors = ['Items são obrigatórios'];

      StockTransactionValidator.mockImplementation(() => ({
        validateCreate: jest.fn().mockResolvedValue(validationErrors)
      }));

      const result = await stockTransactionService.create(mockData);

      expect(result).toEqual({ errors: validationErrors });
      expect(mockStockTransactionRepo.create).not.toHaveBeenCalled();
    });

    it('deve continuar criação quando errors é undefined', async () => {
      const mockData = {
        items: [
          {
            resourceId: 'resource-1',
            quantity: 10,
            type: 'IN'
          }
        ]
      };

      const mockTransaction = { id: '1', items: mockData.items };

      StockTransactionValidator.mockImplementation(() => ({
        validateCreate: jest.fn().mockResolvedValue(undefined)
      }));
      mockStockTransactionRepo.create.mockResolvedValue(mockTransaction);

      const result = await stockTransactionService.create(mockData);

      expect(result).toEqual({ stockTransaction: mockTransaction });
    });

    it('deve continuar criação quando errors é null', async () => {
      const mockData = {
        items: [
          {
            resourceId: 'resource-1',
            quantity: 10,
            type: 'IN'
          }
        ]
      };

      const mockTransaction = { id: '1', items: mockData.items };

      StockTransactionValidator.mockImplementation(() => ({
        validateCreate: jest.fn().mockResolvedValue(null)
      }));
      mockStockTransactionRepo.create.mockResolvedValue(mockTransaction);

      const result = await stockTransactionService.create(mockData);

      expect(result).toEqual({ stockTransaction: mockTransaction });
    });

    it('deve retornar erro interno em caso de exceção', async () => {
      const mockData = { items: [{ resourceId: '1', quantity: 10, type: 'IN' }] };

      StockTransactionValidator.mockImplementation(() => ({
        validateCreate: jest.fn().mockRejectedValue(new Error('DB Error'))
      }));

      const result = await stockTransactionService.create(mockData);

      expect(result).toEqual({ errors: [{ error: "Internal server error" }] });
    });
  });

  describe('list', () => {
    it('deve retornar lista de transactions', async () => {
      const mockTransactions = [{ id: '1', items: [] }];
      mockStockTransactionRepo.findAll.mockResolvedValue(mockTransactions);

      const result = await stockTransactionService.list();

      expect(mockStockTransactionRepo.findAll).toHaveBeenCalled();
      expect(result).toEqual({ stockTransactions: mockTransactions });
    });

    it('deve retornar erro interno em caso de falha', async () => {
      mockStockTransactionRepo.findAll.mockRejectedValue(new Error('DB Error'));

      const result = await stockTransactionService.list();

      expect(result).toEqual({ errors: [{ error: "Internal server error" }] });
    });
  });

  describe('get', () => {
    it('deve retornar transaction por ID', async () => {
      const mockTransaction = { id: '1', items: [] };

      StockTransactionValidator.mockImplementation(() => ({
        validateGet: jest.fn().mockResolvedValue([])
      }));
      mockStockTransactionRepo.findById.mockResolvedValue(mockTransaction);

      const result = await stockTransactionService.get('1');

      expect(result).toEqual({ stockTransaction: mockTransaction });
    });

    it('deve retornar erro quando transaction não encontrada', async () => {
      StockTransactionValidator.mockImplementation(() => ({
        validateGet: jest.fn().mockResolvedValue([])
      }));
      mockStockTransactionRepo.findById.mockResolvedValue(null);

      const result = await stockTransactionService.get('999');

      expect(result).toEqual({ errors: ["Transação de estoque não encontrada"] });
    });

    it('deve retornar erros de validação quando errors existe e tem length > 0', async () => {
      const validationErrors = ['ID inválido'];

      StockTransactionValidator.mockImplementation(() => ({
        validateGet: jest.fn().mockResolvedValue(validationErrors)
      }));

      const result = await stockTransactionService.get('invalid');

      expect(result).toEqual({ errors: validationErrors });
    });

    it('deve continuar busca quando errors é undefined', async () => {
      const mockTransaction = { id: '1', items: [] };

      StockTransactionValidator.mockImplementation(() => ({
        validateGet: jest.fn().mockResolvedValue(undefined)
      }));
      mockStockTransactionRepo.findById.mockResolvedValue(mockTransaction);

      const result = await stockTransactionService.get('1');

      expect(result).toEqual({ stockTransaction: mockTransaction });
    });

    it('deve continuar busca quando errors é null', async () => {
      const mockTransaction = { id: '1', items: [] };

      StockTransactionValidator.mockImplementation(() => ({
        validateGet: jest.fn().mockResolvedValue(null)
      }));
      mockStockTransactionRepo.findById.mockResolvedValue(mockTransaction);

      const result = await stockTransactionService.get('1');

      expect(result).toEqual({ stockTransaction: mockTransaction });
    });

    it('deve retornar erro interno em caso de exceção', async () => {
      StockTransactionValidator.mockImplementation(() => ({
        validateGet: jest.fn().mockRejectedValue(new Error('Validation Error'))
      }));

      const result = await stockTransactionService.get('1');

      expect(result).toEqual({ errors: [{ error: "Internal server error" }] });
    });
  });

  describe('delete', () => {
    const deletable = (type, quantity) => {
      StockTransactionValidator.mockImplementation(() => ({
        validateDelete: jest.fn().mockResolvedValue([])
      }));
      mockStockTransactionRepo.findById.mockResolvedValue({
        id: '1',
        items: [{ resourceId: 'resource-1', quantity, type }]
      });
    };

    it('deve deletar transaction tipo IN e reverter inventory sem ficar negativo', async () => {
      deletable('IN', 10);

      await stockTransactionService.delete('1');

      expect(mockStockTransactionRepo.softDelete).toHaveBeenCalledWith('1');
      expect(mockInventoryRepository.decrementToZeroFloor).toHaveBeenCalledWith('resource-1', 10);
    });

    it('deve deletar transaction tipo OUT e devolver a quantidade ao inventory', async () => {
      deletable('OUT', 5);

      await stockTransactionService.delete('1');

      expect(mockInventoryRepository.increment).toHaveBeenCalledWith('resource-1', 5);
    });

    it('deve ignorar transaction quando não encontrada após softDelete', async () => {
      StockTransactionValidator.mockImplementation(() => ({
        validateDelete: jest.fn().mockResolvedValue([])
      }));
      mockStockTransactionRepo.findById.mockResolvedValue(null);

      await stockTransactionService.delete('1');

      expect(mockInventoryRepository.increment).not.toHaveBeenCalled();
      expect(mockInventoryRepository.decrementToZeroFloor).not.toHaveBeenCalled();
    });

    it('deve retornar erros de validação quando errors existe e tem length > 0', async () => {
      const validationErrors = ['ID inválido'];

      StockTransactionValidator.mockImplementation(() => ({
        validateDelete: jest.fn().mockResolvedValue(validationErrors)
      }));

      const result = await stockTransactionService.delete('invalid');

      expect(result).toEqual({ errors: validationErrors });
      expect(mockStockTransactionRepo.softDelete).not.toHaveBeenCalled();
    });

    it('deve continuar deleção quando errors é undefined', async () => {
      const mockTransaction = {
        id: '1',
        items: [
          {
            resourceId: 'resource-1',
            quantity: 10,
            type: 'IN'
          }
        ]
      };

      StockTransactionValidator.mockImplementation(() => ({
        validateDelete: jest.fn().mockResolvedValue(undefined)
      }));
      mockStockTransactionRepo.findById.mockResolvedValue(mockTransaction);

      await stockTransactionService.delete('1');

      expect(mockStockTransactionRepo.softDelete).toHaveBeenCalledWith('1');
    });

    it('deve continuar deleção quando errors é null', async () => {
      const mockTransaction = {
        id: '1',
        items: [
          {
            resourceId: 'resource-1',
            quantity: 10,
            type: 'IN'
          }
        ]
      };

      StockTransactionValidator.mockImplementation(() => ({
        validateDelete: jest.fn().mockResolvedValue(null)
      }));
      mockStockTransactionRepo.findById.mockResolvedValue(mockTransaction);

      await stockTransactionService.delete('1');

      expect(mockStockTransactionRepo.softDelete).toHaveBeenCalledWith('1');
    });

    it('deve retornar erro interno em caso de exceção', async () => {
      StockTransactionValidator.mockImplementation(() => ({
        validateDelete: jest.fn().mockRejectedValue(new Error('DB Error'))
      }));

      const result = await stockTransactionService.delete('1');

      expect(result).toEqual({ errors: [{ error: "Internal server error" }] });
    });
  });
});