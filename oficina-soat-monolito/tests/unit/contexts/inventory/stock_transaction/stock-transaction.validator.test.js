import { StockTransactionValidator } from '../../../../../src/contexts/inventory/stock_transaction/application/validators/stock-transaction.validator.js';

const makeRepos = (overrides = {}) => ({
  stockTransactionRepository: {
    findById: jest.fn().mockResolvedValue({ id: 1 }),
    ...overrides.stockTransactionRepository,
  },
  inventoryRepository: {
    findByResourceId: jest.fn().mockResolvedValue({ quantity: 100 }),
    ...overrides.inventoryRepository,
  },
  resourceRepository: {
    findById: jest.fn().mockResolvedValue({ id: 'res-1', name: 'Óleo' }),
    ...overrides.resourceRepository,
  },
});

describe('StockTransactionValidator', () => {
  describe('validateCreate', () => {
    it('deve retornar erro quando items estiver ausente', async () => {
      const { stockTransactionRepository, inventoryRepository, resourceRepository } = makeRepos();
      const validator = new StockTransactionValidator(
        {},
        stockTransactionRepository,
        inventoryRepository,
        resourceRepository,
      );
      const errors = await validator.validateCreate();
      expect(errors).toContain('Items da transação são obrigatórios e devem ser uma lista não vazia');
    });

    it('deve retornar erro quando items for array vazio', async () => {
      const { stockTransactionRepository, inventoryRepository, resourceRepository } = makeRepos();
      const validator = new StockTransactionValidator(
        { items: [] },
        stockTransactionRepository,
        inventoryRepository,
        resourceRepository,
      );
      const errors = await validator.validateCreate();
      expect(errors).toContain('Items da transação são obrigatórios e devem ser uma lista não vazia');
    });

    it('deve retornar erro quando item não tiver resourceId', async () => {
      const repos = makeRepos();
      const validator = new StockTransactionValidator(
        { items: [{ quantity: 2, type: 'IN' }] },
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateCreate();
      expect(errors).toContain('resourceId é obrigatório para cada item');
    });

    it('deve retornar erro quando recurso não existir', async () => {
      const repos = makeRepos({
        resourceRepository: { findById: jest.fn().mockResolvedValue(null) },
      });
      const validator = new StockTransactionValidator(
        { items: [{ resourceId: 'res-999', quantity: 2, type: 'IN' }] },
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateCreate();
      expect(errors).toContain('Recurso com id res-999 não encontrado');
    });

    it('deve retornar erro quando quantity for zero ou negativo', async () => {
      const repos = makeRepos();
      const validator = new StockTransactionValidator(
        { items: [{ resourceId: 'res-1', quantity: 0, type: 'IN' }] },
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateCreate();
      expect(errors).toContain('quantity deve ser um número inteiro maior que zero para cada item');
    });

    it('deve retornar erro quando type for inválido', async () => {
      const repos = makeRepos();
      const validator = new StockTransactionValidator(
        { items: [{ resourceId: 'res-1', quantity: 3, type: 'INVALID' }] },
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateCreate();
      expect(errors).toContain("type deve ser 'IN' ou 'OUT' para cada item");
    });

    it('deve retornar erro quando quantidade OUT exceder estoque disponível', async () => {
      const repos = makeRepos({
        inventoryRepository: { findByResourceId: jest.fn().mockResolvedValue({ quantity: 5 }) },
      });
      const validator = new StockTransactionValidator(
        { items: [{ resourceId: 'res-1', quantity: 10, type: 'OUT' }] },
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateCreate();
      expect(errors.some(e => e.includes('Quantidade insuficiente em estoque'))).toBe(true);
    });

    it('deve retornar erro quando não houver estoque registrado para item OUT', async () => {
      const repos = makeRepos({
        inventoryRepository: { findByResourceId: jest.fn().mockResolvedValue(null) },
      });
      const validator = new StockTransactionValidator(
        { items: [{ resourceId: 'res-1', quantity: 3, type: 'OUT' }] },
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateCreate();
      expect(errors.some(e => e.includes('Quantidade insuficiente em estoque'))).toBe(true);
    });

    it('deve retornar array vazio para transação IN válida', async () => {
      const repos = makeRepos();
      const validator = new StockTransactionValidator(
        { items: [{ resourceId: 'res-1', quantity: 5, type: 'IN' }] },
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateCreate();
      expect(errors).toHaveLength(0);
    });

    it('deve retornar array vazio para transação OUT válida com estoque suficiente', async () => {
      const repos = makeRepos({
        inventoryRepository: { findByResourceId: jest.fn().mockResolvedValue({ quantity: 50 }) },
      });
      const validator = new StockTransactionValidator(
        { items: [{ resourceId: 'res-1', quantity: 10, type: 'OUT' }] },
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateCreate();
      expect(errors).toHaveLength(0);
    });
  });

  describe('validateGet', () => {
    it('deve retornar erro quando id não for fornecido', async () => {
      const repos = makeRepos();
      const validator = new StockTransactionValidator(
        {},
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateGet(null);
      expect(errors).toContain('ID é obrigatório');
    });

    it('deve retornar array vazio para id válido', async () => {
      const repos = makeRepos();
      const validator = new StockTransactionValidator(
        {},
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateGet(1);
      expect(errors).toHaveLength(0);
    });
  });

  describe('validateDelete', () => {
    it('deve retornar erro quando id não for fornecido', async () => {
      const repos = makeRepos();
      const validator = new StockTransactionValidator(
        {},
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateDelete(null);
      expect(errors).toContain('ID é obrigatório');
    });

    it('deve retornar erro quando transação não existir', async () => {
      const repos = makeRepos({
        stockTransactionRepository: { findById: jest.fn().mockResolvedValue(null) },
      });
      const validator = new StockTransactionValidator(
        {},
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateDelete(999);
      expect(errors).toContain('Transação de estoque não existente');
    });

    it('deve retornar array vazio quando transação existir', async () => {
      const repos = makeRepos();
      const validator = new StockTransactionValidator(
        {},
        repos.stockTransactionRepository,
        repos.inventoryRepository,
        repos.resourceRepository,
      );
      const errors = await validator.validateDelete(1);
      expect(errors).toHaveLength(0);
    });
  });
});
