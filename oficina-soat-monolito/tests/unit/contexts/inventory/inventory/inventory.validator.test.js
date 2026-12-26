import { InventoryValidator } from '../../../../../src/contexts/inventory/inventory/application/validators/inventory.validator.js';

const makeRepo = (overrides = {}) => ({
  findAll: jest.fn().mockResolvedValue([]),
  ...overrides,
});

describe('InventoryValidator', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('validateGet()', () => {
    it('deve retornar array vazio quando id é fornecido', async () => {
      const validator = new InventoryValidator(makeRepo());
      const errors = await validator.validateGet('some-id');
      expect(errors).toEqual([]);
    });

    it('deve retornar erro quando id não é fornecido', async () => {
      const validator = new InventoryValidator(makeRepo());
      const errors = await validator.validateGet(null);
      expect(errors).toContain('ID é obrigatório');
    });

    it('deve retornar erro quando id é undefined', async () => {
      const validator = new InventoryValidator(makeRepo());
      const errors = await validator.validateGet(undefined);
      expect(errors).toContain('ID é obrigatório');
    });
  });
});
