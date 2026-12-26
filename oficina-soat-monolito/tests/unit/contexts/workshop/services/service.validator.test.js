import { ServiceValidator } from '../../../../../src/contexts/workshop/services/application/validators/service.validator.js';

const makeServiceRepo = (overrides = {}) => ({
  findByName: jest.fn().mockResolvedValue(null),
  findById: jest.fn().mockResolvedValue({ id: 's1', deletedAt: null }),
  ...overrides,
});

const makeResourceRepo = (overrides = {}) => ({
  findById: jest.fn().mockResolvedValue({ id: 'r1' }),
  ...overrides,
});

const validCreateData = {
  name: 'Troca de óleo',
  description: 'Troca completa do óleo do motor',
  price: 150,
  resources: [{ resourceId: 'r1', quantity: 2 }],
};

describe('ServiceValidator', () => {
  beforeEach(() => jest.clearAllMocks());


  describe('validateCreatePresence()', () => {
    it('sem erros para dados presentes válidos', async () => {
      const v = new ServiceValidator(validCreateData, makeServiceRepo(), makeResourceRepo());
      await v.validateCreatePresence();
      expect(v.errors).toEqual([]);
    });

    it('erro se name ausente', async () => {
      const v = new ServiceValidator({ ...validCreateData, name: '' }, makeServiceRepo(), makeResourceRepo());
      await v.validateCreatePresence();
      expect(v.errors).toContain('Nome é obrigatório e deve ser uma string não vazia.');
    });

    it('erro se name não é string', async () => {
      const v = new ServiceValidator({ ...validCreateData, name: 123 }, makeServiceRepo(), makeResourceRepo());
      await v.validateCreatePresence();
      expect(v.errors).toContain('Nome é obrigatório e deve ser uma string não vazia.');
    });

    it('erro se description ausente', async () => {
      const v = new ServiceValidator({ ...validCreateData, description: '' }, makeServiceRepo(), makeResourceRepo());
      await v.validateCreatePresence();
      expect(v.errors).toContain('Descrição é obrigatória e deve ser uma string não vazia.');
    });

    it('erro se description não é string', async () => {
      const v = new ServiceValidator({ ...validCreateData, description: 123 }, makeServiceRepo(), makeResourceRepo());
      await v.validateCreatePresence();
      expect(v.errors).toContain('Descrição é obrigatória e deve ser uma string não vazia.');
    });

    it('erro se price é negativo', async () => {
      const v = new ServiceValidator({ ...validCreateData, price: -10 }, makeServiceRepo(), makeResourceRepo());
      await v.validateCreatePresence();
      expect(v.errors).toContain('Preço é obrigatório e deve ser um número não negativo.');
    });

    it('erro se price é null', async () => {
      const v = new ServiceValidator({ ...validCreateData, price: null }, makeServiceRepo(), makeResourceRepo());
      await v.validateCreatePresence();
      expect(v.errors).toContain('Preço é obrigatório e deve ser um número não negativo.');
    });

    it('aceita price igual a 0', async () => {
      const v = new ServiceValidator({ ...validCreateData, price: 0 }, makeServiceRepo(), makeResourceRepo());
      await v.validateCreatePresence();
      expect(v.errors).not.toContain('Preço é obrigatório e deve ser um número não negativo.');
    });
  });

  describe('validateUpdatePresence()', () => {
    it('sem erros para dados de update válidos', async () => {
      const v = new ServiceValidator({ name: 'Novo Nome' }, makeServiceRepo(), makeResourceRepo());
      const errors = await v.validateUpdatePresence();
      expect(errors).toEqual([]);
    });

    it('erro se createdAt presente', async () => {
      const v = new ServiceValidator({ createdAt: new Date() }, makeServiceRepo(), makeResourceRepo());
      const errors = await v.validateUpdatePresence();
      expect(errors.some(e => e.includes('createdAt'))).toBe(true);
    });

    it('erro se updatedAt presente', async () => {
      const v = new ServiceValidator({ updatedAt: new Date() }, makeServiceRepo(), makeResourceRepo());
      const errors = await v.validateUpdatePresence();
      expect(errors.some(e => e.includes('updatedAt'))).toBe(true);
    });

    it('erro se deletedAt presente', async () => {
      const v = new ServiceValidator({ deletedAt: new Date() }, makeServiceRepo(), makeResourceRepo());
      const errors = await v.validateUpdatePresence();
      expect(errors.some(e => e.includes('deletedAt'))).toBe(true);
    });

    it('erro se name é string vazia', async () => {
      const v = new ServiceValidator({ name: '   ' }, makeServiceRepo(), makeResourceRepo());
      const errors = await v.validateUpdatePresence();
      expect(errors).toContain('Nome deve ser uma string não vazia.');
    });

    it('erro se description é string vazia', async () => {
      const v = new ServiceValidator({ description: '   ' }, makeServiceRepo(), makeResourceRepo());
      const errors = await v.validateUpdatePresence();
      expect(errors).toContain('Descrição deve ser uma string não vazia.');
    });

    it('erro se price é negativo', async () => {
      const v = new ServiceValidator({ price: -5 }, makeServiceRepo(), makeResourceRepo());
      const errors = await v.validateUpdatePresence();
      expect(errors).toContain('Preço deve ser um número não negativo.');
    });
  });


  describe('validateCreate()', () => {
    it('retorna vazio para dados válidos', async () => {
      const v = new ServiceValidator(validCreateData, makeServiceRepo(), makeResourceRepo());
      expect(await v.validateCreate()).toEqual([]);
    });

    it('para na presença de erros de presença', async () => {
      const v = new ServiceValidator({ ...validCreateData, name: '' }, makeServiceRepo(), makeResourceRepo());
      const errors = await v.validateCreate();
      expect(errors.length).toBeGreaterThan(0);
    });

    it('erro se serviço com mesmo nome já existe', async () => {
      const sRepo = makeServiceRepo({ findByName: jest.fn().mockResolvedValue({ id: 's99' }) });
      const v = new ServiceValidator(validCreateData, sRepo, makeResourceRepo());
      expect(await v.validateCreate()).toContain('Já existe um serviço com este nome.');
    });

    it('erro se resources ausente', async () => {
      const data = { ...validCreateData, resources: undefined };
      const v = new ServiceValidator(data, makeServiceRepo(), makeResourceRepo());
      expect(await v.validateCreate()).toContain('resources é obrigatório e deve ser um array não vazio.');
    });

    it('erro se resources array vazio', async () => {
      const data = { ...validCreateData, resources: [] };
      const v = new ServiceValidator(data, makeServiceRepo(), makeResourceRepo());
      expect(await v.validateCreate()).toContain('resources é obrigatório e deve ser um array não vazio.');
    });

    it('erro se item de resources não é objeto', async () => {
      const data = { ...validCreateData, resources: ['nao-e-objeto'] };
      const v = new ServiceValidator(data, makeServiceRepo(), makeResourceRepo());
      expect(await v.validateCreate()).toContain('Os itens de resources não seguem o formato esperado.');
    });

    it('erro se quantidade do recurso é <= 0', async () => {
      const data = { ...validCreateData, resources: [{ resourceId: 'r1', quantity: 0 }] };
      const v = new ServiceValidator(data, makeServiceRepo(), makeResourceRepo());
      const errors = await v.validateCreate();
      expect(errors.some(e => e.includes('deve ser maior que zero'))).toBe(true);
    });

    it('erro se recurso não encontrado', async () => {
      const rRepo = makeResourceRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = new ServiceValidator(validCreateData, makeServiceRepo(), rRepo);
      const errors = await v.validateCreate();
      expect(errors.some(e => e.includes('não encontrado'))).toBe(true);
    });
  });

  describe('validateUpdate()', () => {
    it('retorna vazio para atualização válida', async () => {
      const v = new ServiceValidator({ name: 'Novo' }, makeServiceRepo(), makeResourceRepo());
      expect(await v.validateUpdate('s1')).toEqual([]);
    });

    it('para na presença de erros de updatePresence', async () => {
      const v = new ServiceValidator({ createdAt: new Date() }, makeServiceRepo(), makeResourceRepo());
      const errors = await v.validateUpdate('s1');
      expect(errors.length).toBeGreaterThan(0);
    });

    it('erro se serviço não encontrado', async () => {
      const sRepo = makeServiceRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = new ServiceValidator({ name: 'Novo' }, sRepo, makeResourceRepo());
      expect(await v.validateUpdate('nao-existe')).toContain('Serviço não encontrado');
    });

    it('erro se nome já existe em outro serviço', async () => {
      const sRepo = makeServiceRepo({
        findById: jest.fn().mockResolvedValue({ id: 's1', deletedAt: null }),
        findByName: jest.fn().mockResolvedValue({ id: 's99' }),
      });
      const v = new ServiceValidator({ name: 'Duplicado' }, sRepo, makeResourceRepo());
      expect(await v.validateUpdate('s1')).toContain('Já existe um serviço com este nome.');
    });

    it('não erra quando nome pertence ao mesmo serviço', async () => {
      const sRepo = makeServiceRepo({
        findById: jest.fn().mockResolvedValue({ id: 's1', deletedAt: null }),
        findByName: jest.fn().mockResolvedValue({ id: 's1' }),
      });
      const v = new ServiceValidator({ name: 'Mesmo Nome' }, sRepo, makeResourceRepo());
      expect(await v.validateUpdate('s1')).not.toContain('Já existe um serviço com este nome.');
    });

    it('erro se resources array vazio', async () => {
      const v = new ServiceValidator({ resources: [] }, makeServiceRepo(), makeResourceRepo());
      expect(await v.validateUpdate('s1')).toContain('resources deve ser um array não vazio.');
    });

    it('erro se recurso do update não encontrado', async () => {
      const rRepo = makeResourceRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = new ServiceValidator({ resources: ['r-inexistente'] }, makeServiceRepo(), rRepo);
      const errors = await v.validateUpdate('s1');
      expect(errors.some(e => e.includes('não encontrado'))).toBe(true);
    });
  });


  describe('validateRestore()', () => {
    it('retorna vazio quando serviço está deletado', async () => {
      const sRepo = makeServiceRepo({
        findById: jest.fn().mockResolvedValue({ id: 's1', deletedAt: new Date() }),
      });
      const v = new ServiceValidator({}, sRepo, makeResourceRepo());
      expect(await v.validateRestore('s1')).toEqual([]);
    });

    it('erro se serviço não encontrado', async () => {
      const sRepo = makeServiceRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = new ServiceValidator({}, sRepo, makeResourceRepo());
      expect(await v.validateRestore('nao-existe')).toContain('Serviço não encontrado');
    });

    it('erro se serviço não está deletado', async () => {
      const v = new ServiceValidator({}, makeServiceRepo(), makeResourceRepo());
      expect(await v.validateRestore('s1')).toContain('Serviço não está deletado');
    });
  });


  describe('validateDelete()', () => {
    it('retorna vazio quando serviço existe e não está deletado', async () => {
      const v = new ServiceValidator({}, makeServiceRepo(), makeResourceRepo());
      expect(await v.validateDelete('s1')).toEqual([]);
    });

    it('erro se serviço não encontrado', async () => {
      const sRepo = makeServiceRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = new ServiceValidator({}, sRepo, makeResourceRepo());
      expect(await v.validateDelete('nao-existe')).toContain('Serviço não encontrado');
    });

    it('erro se serviço já está deletado', async () => {
      const sRepo = makeServiceRepo({
        findById: jest.fn().mockResolvedValue({ id: 's1', deletedAt: new Date() }),
      });
      const v = new ServiceValidator({}, sRepo, makeResourceRepo());
      expect(await v.validateDelete('s1')).toContain('Serviço já está deletado');
    });
  });
});
