import { ResourceValidator } from '../../../../../src/contexts/inventory/resources/application/validators/resource.validator.js';

const makeRepo = (overrides = {}) => ({
  findByName: jest.fn().mockResolvedValue(null),
  findById: jest.fn().mockResolvedValue({ id: 1, name: 'Óleo', deletedAt: null }),
  ...overrides,
});

describe('ResourceValidator', () => {
  describe('validateCreate', () => {
    it('deve retornar erro quando name estiver ausente', async () => {
      const validator = new ResourceValidator({ description: 'Desc', price: 10 }, makeRepo());
      const errors = await validator.validateCreate();
      expect(errors).toContain('Nome é obrigatório');
    });

    it('deve retornar erro quando description estiver ausente', async () => {
      const validator = new ResourceValidator({ name: 'Filtro', price: 10 }, makeRepo());
      const errors = await validator.validateCreate();
      expect(errors).toContain('Descrição é obrigatória');
    });

    it('deve retornar erro quando price for negativo', async () => {
      const validator = new ResourceValidator({ name: 'Filtro', description: 'Desc', price: -5 }, makeRepo());
      const errors = await validator.validateCreate();
      expect(errors).toContain('Preço é inválido');
    });

    it('deve retornar erro quando price for nulo', async () => {
      const validator = new ResourceValidator({ name: 'Filtro', description: 'Desc', price: null }, makeRepo());
      const errors = await validator.validateCreate();
      expect(errors).toContain('Preço é inválido');
    });

    it('deve retornar erro quando name já existir', async () => {
      const repo = makeRepo({ findByName: jest.fn().mockResolvedValue({ id: 99, name: 'Filtro' }) });
      const validator = new ResourceValidator({ name: 'Filtro', description: 'Desc', price: 10 }, repo);
      const errors = await validator.validateCreate();
      expect(errors).toContain('Nome já existe');
    });

    it('deve retornar array vazio quando dados forem válidos e nome único', async () => {
      const validator = new ResourceValidator({ name: 'Vela', description: 'Vela de ignição', price: 25 }, makeRepo());
      const errors = await validator.validateCreate();
      expect(errors).toHaveLength(0);
    });
  });

  describe('validateGet', () => {
    it('deve retornar erro quando id não for fornecido', async () => {
      const validator = new ResourceValidator({}, makeRepo());
      const errors = await validator.validateGet(null);
      expect(errors).toContain('ID é obrigatório');
    });

    it('deve retornar array vazio para id válido', async () => {
      const validator = new ResourceValidator({}, makeRepo());
      const errors = await validator.validateGet(1);
      expect(errors).toHaveLength(0);
    });
  });

  describe('validateUpdate', () => {
    it('deve retornar erro quando id não for fornecido', async () => {
      const validator = new ResourceValidator({ name: 'Novo nome' }, makeRepo());
      const errors = await validator.validateUpdate(null);
      expect(errors).toContain('ID é obrigatório');
    });

    it('deve retornar erro quando nenhum dado for fornecido', async () => {
      const validator = new ResourceValidator({}, makeRepo());
      const errors = await validator.validateUpdate(1);
      expect(errors).toContain('Nenhum dado fornecido para atualização');
    });

    it('deve retornar erro quando recurso não existir', async () => {
      const repo = makeRepo({ findById: jest.fn().mockResolvedValue(null) });
      const validator = new ResourceValidator({ name: 'Novo' }, repo);
      const errors = await validator.validateUpdate(99);
      expect(errors).toContain('Recurso não existente');
    });

    it('deve retornar erro quando novo name já pertencer a outro recurso', async () => {
      const repo = makeRepo({
        findById: jest.fn().mockResolvedValue({ id: 1, name: 'Vela' }),
        findByName: jest.fn().mockResolvedValue({ id: 2, name: 'Filtro' }),
      });
      const validator = new ResourceValidator({ name: 'Filtro' }, repo);
      const errors = await validator.validateUpdate(1);
      expect(errors).toContain('Nome já existe');
    });

    it('deve retornar array vazio para dados válidos', async () => {
      const repo = makeRepo({ findByName: jest.fn().mockResolvedValue(null) });
      const validator = new ResourceValidator({ description: 'Nova descrição' }, repo);
      const errors = await validator.validateUpdate(1);
      expect(errors).toHaveLength(0);
    });
  });

  describe('validateDelete', () => {
    it('deve retornar erro quando id não for fornecido', async () => {
      const validator = new ResourceValidator({}, makeRepo());
      const errors = await validator.validateDelete(null);
      expect(errors).toContain('ID é obrigatório');
    });

    it('deve retornar erro quando recurso não existir', async () => {
      const repo = makeRepo({ findById: jest.fn().mockResolvedValue(null) });
      const validator = new ResourceValidator({}, repo);
      const errors = await validator.validateDelete(99);
      expect(errors).toContain('Recurso não existente');
    });

    it('deve retornar array vazio quando recurso existir', async () => {
      const validator = new ResourceValidator({}, makeRepo());
      const errors = await validator.validateDelete(1);
      expect(errors).toHaveLength(0);
    });
  });

  describe('validateRestore', () => {
    it('deve retornar erro quando id não for fornecido', async () => {
      const validator = new ResourceValidator({}, makeRepo());
      const errors = await validator.validateRestore(null);
      expect(errors).toContain('ID é obrigatório');
    });

    it('deve retornar erro quando recurso não existir', async () => {
      const repo = makeRepo({ findById: jest.fn().mockResolvedValue(null) });
      const validator = new ResourceValidator({}, repo);
      const errors = await validator.validateRestore(99);
      expect(errors).toContain('Recurso não existente');
    });

    it('deve retornar erro quando recurso não estiver deletado', async () => {
      const repo = makeRepo({ findById: jest.fn().mockResolvedValue({ id: 1, deletedAt: null }) });
      const validator = new ResourceValidator({}, repo);
      const errors = await validator.validateRestore(1);
      expect(errors).toContain('Recurso não está deletado');
    });

    it('deve retornar array vazio quando recurso estiver deletado', async () => {
      const repo = makeRepo({
        findById: jest.fn().mockResolvedValue({ id: 1, deletedAt: new Date() }),
      });
      const validator = new ResourceValidator({}, repo);
      const errors = await validator.validateRestore(1);
      expect(errors).toHaveLength(0);
    });
  });
});
