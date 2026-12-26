import { ServiceOrderValidator } from '../../../../../src/contexts/workshop/service_order/application/validators/service_order.validator.js';

const makeSoRepo = (overrides = {}) => ({
  findById: jest.fn().mockResolvedValue({ id: 'so1', status: 'RECEIVED', deletedAt: null, services: [] }),
  ...overrides,
});

const makeServiceRepo = (overrides = {}) => ({
  findById: jest.fn().mockResolvedValue({ id: 'srv1' }),
  ...overrides,
});

const makeMechanicRepo = (overrides = {}) => ({
  findById: jest.fn().mockResolvedValue({ id: 'm1' }),
  ...overrides,
});

const makeVehicleRepo = (overrides = {}) => ({
  findById: jest.fn().mockResolvedValue({ id: 'v1' }),
  ...overrides,
});

const makeClientRepo = (overrides = {}) => ({
  findById: jest.fn().mockResolvedValue({ id: 'c1' }),
  ...overrides,
});

const makeInventoryRepo = (overrides = {}) => ({
  findManyByCondition: jest.fn().mockResolvedValue([]),
  ...overrides,
});

const makeValidator = (data, overrides = {}) =>
  new ServiceOrderValidator(
    data,
    overrides.soRepo || makeSoRepo(),
    overrides.serviceRepo || makeServiceRepo(),
    overrides.mechanicRepo || makeMechanicRepo(),
    overrides.vehicleRepo || makeVehicleRepo(),
    overrides.clientRepo || makeClientRepo(),
    overrides.inventoryRepo || makeInventoryRepo(),
  );

const validCreateData = {
  services: ['srv1'],
  description: 'Revisão completa',
  vehicleId: 'v1',
};

describe('ServiceOrderValidator', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('validateCreatePresence()', () => {
    it('sem erros para dados válidos', async () => {
      const v = makeValidator(validCreateData);
      await v.validateCreatePresence();
      expect(v.errors).toEqual([]);
    });

    it('erro se services ausente', async () => {
      const v = makeValidator({ ...validCreateData, services: null });
      await v.validateCreatePresence();
      expect(v.errors).toContain('services é obrigatório e deve ser um array não vazio.');
    });

    it('erro se services array vazio', async () => {
      const v = makeValidator({ ...validCreateData, services: [] });
      await v.validateCreatePresence();
      expect(v.errors).toContain('services é obrigatório e deve ser um array não vazio.');
    });

    it('erro se status fornecido na criação', async () => {
      const v = makeValidator({ ...validCreateData, status: 'RECEIVED' });
      await v.validateCreatePresence();
      expect(v.errors).toContain('Não é possível definir o status ao criar uma ordem de serviço, atualize a ordem após a criação para alterar o status.');
    });

    it('erro se description ausente', async () => {
      const v = makeValidator({ ...validCreateData, description: '' });
      await v.validateCreatePresence();
      expect(v.errors).toContain('description é obrigatório e deve ser uma string não vazia.');
    });

    it('erro se createdAt fornecido', async () => {
      const v = makeValidator({ ...validCreateData, createdAt: new Date() });
      await v.validateCreatePresence();
      expect(v.errors.some(e => e.includes('createdAt'))).toBe(true);
    });

    it('erro se updatedAt fornecido', async () => {
      const v = makeValidator({ ...validCreateData, updatedAt: new Date() });
      await v.validateCreatePresence();
      expect(v.errors.some(e => e.includes('updatedAt'))).toBe(true);
    });

    it('erro se deletedAt fornecido', async () => {
      const v = makeValidator({ ...validCreateData, deletedAt: new Date() });
      await v.validateCreatePresence();
      expect(v.errors.some(e => e.includes('deletedAt'))).toBe(true);
    });

    it('erro se proposalId fornecido', async () => {
      const v = makeValidator({ ...validCreateData, proposalId: 'p1' });
      await v.validateCreatePresence();
      expect(v.errors).toContain('Não é possível definir a proposta ao criar uma ordem de serviço.');
    });

    it('erro se vehicleId ausente', async () => {
      const v = makeValidator({ ...validCreateData, vehicleId: '' });
      await v.validateCreatePresence();
      expect(v.errors).toContain('vehicleId é obrigatório e deve ser uma string não vazia.');
    });
  });

  describe('validateUpdatePresence()', () => {
    it('sem erros para dados válidos', async () => {
      const v = makeValidator({ description: 'Nova desc' });
      await v.validateUpdatePresence();
      expect(v.errors).toEqual([]);
    });

    it('erro se proposalId fornecido', async () => {
      const v = makeValidator({ proposalId: 'p1' });
      await v.validateUpdatePresence();
      expect(v.errors).toContain('Não é possível alterar a proposta de uma ordem de serviço.');
    });

    it('erro se mechanicId fornecido', async () => {
      const v = makeValidator({ mechanicId: 'm1' });
      await v.validateUpdatePresence();
      expect(v.errors).toContain('Não é possível alterar o mecânico por este meio. Utilize o endpoint específico para atribuir um mecânico.');
    });

    it('erro se services array vazio', async () => {
      const v = makeValidator({ services: [] });
      await v.validateUpdatePresence();
      expect(v.errors).toContain('services deve ser um array não vazio.');
    });

    it('sem erros se services array não vazio', async () => {
      const v = makeValidator({ services: ['srv1'] });
      await v.validateUpdatePresence();
      expect(v.errors).not.toContain('services deve ser um array não vazio.');
    });
  });

  describe('validateCreate()', () => {
    it('retorna vazio para dados válidos', async () => {
      expect(await makeValidator(validCreateData).validateCreate()).toEqual([]);
    });

    it('para se há erros de presença', async () => {
      const v = makeValidator({ ...validCreateData, description: '' });
      const errors = await v.validateCreate();
      expect(errors.length).toBeGreaterThan(0);
    });

    it('erro se createProposal não é booleano', async () => {
      const data = { ...validCreateData, createProposal: 'sim' };
      const v = makeValidator(data);
      const errors = await v.validateCreate();
      expect(errors).toContain('Informe um valor booleano para o parametro createProposal');
    });

    it('não erra quando createProposal é booleano', async () => {
      const data = { ...validCreateData, createProposal: true };
      const v = makeValidator(data);
      const errors = await v.validateCreate();
      expect(errors).toEqual([]);
    });

    it('erro se mecânico não encontrado', async () => {
      const data = { ...validCreateData, mechanicId: 'm-inexistente' };
      const v = makeValidator(data, { mechanicRepo: makeMechanicRepo({ findById: jest.fn().mockResolvedValue(null) }) });
      expect(await v.validateCreate()).toContain('Mecânico não encontrado.');
    });

    it('erro se veículo não encontrado', async () => {
      const v = makeValidator(validCreateData, { vehicleRepo: makeVehicleRepo({ findById: jest.fn().mockResolvedValue(null) }) });
      expect(await v.validateCreate()).toContain('Veículo não encontrado.');
    });

    it('erro se serviço não encontrado', async () => {
      const v = makeValidator(validCreateData, { serviceRepo: makeServiceRepo({ findById: jest.fn().mockResolvedValue(null) }) });
      const errors = await v.validateCreate();
      expect(errors.some(e => e.includes('não encontrado'))).toBe(true);
    });
  });

  describe('validateUpdate()', () => {
    it('retorna vazio para atualização válida', async () => {
      expect(await makeValidator({ description: 'Nova' }).validateUpdate('so1')).toEqual([]);
    });

    it('para se há erros de presença', async () => {
      const v = makeValidator({ proposalId: 'p1' });
      const errors = await v.validateUpdate('so1');
      expect(errors.length).toBeGreaterThan(0);
    });

    it('erro se veículo não encontrado no update', async () => {
      const v = makeValidator({ vehicleId: 'v-inexistente' }, { vehicleRepo: makeVehicleRepo({ findById: jest.fn().mockResolvedValue(null) }) });
      expect(await v.validateUpdate('so1')).toContain('Veículo não encontrado.');
    });

    it('erro se ordem não encontrada', async () => {
      const v = makeValidator({ description: 'Nova' }, { soRepo: makeSoRepo({ findById: jest.fn().mockResolvedValue(null) }) });
      expect(await v.validateUpdate('nao-existe')).toContain('Ordem de serviço não encontrada');
    });

    it('valida serviços do update', async () => {
      const v = makeValidator(
        { services: ['srv-inexistente'] },
        { serviceRepo: makeServiceRepo({ findById: jest.fn().mockResolvedValue(null) }) },
      );
      const errors = await v.validateUpdate('so1');
      expect(errors.some(e => e.includes('não encontrado'))).toBe(true);
    });

    it('rejeita alteração de status fora do defineStatus', async () => {
      const validator = new ServiceOrderValidator({ status: 'FINISHED' }, {}, {}, {}, {});

      const errors = await validator.validateUpdate('1');

      expect(errors).toContain('Não é possível alterar o status por este meio. Utilize o endpoint defineStatus.');
    });
  });

  describe('validateRestore()', () => {
    it('retorna vazio quando ordem está deletada', async () => {
      const soRepo = makeSoRepo({ findById: jest.fn().mockResolvedValue({ id: 'so1', deletedAt: new Date() }) });
      expect(await makeValidator({}, { soRepo }).validateRestore('so1')).toEqual([]);
    });

    it('erro se ordem não encontrada', async () => {
      const soRepo = makeSoRepo({ findById: jest.fn().mockResolvedValue(null) });
      expect(await makeValidator({}, { soRepo }).validateRestore('nao-existe')).toContain('Ordem de serviço não encontrada');
    });

    it('erro se ordem não está deletada', async () => {
      expect(await makeValidator({}).validateRestore('so1')).toContain('Ordem de serviço não está deletada');
    });
  });

  describe('validateDelete()', () => {
    it('retorna vazio quando ordem existe e não está deletada', async () => {
      expect(await makeValidator({}).validateDelete('so1')).toEqual([]);
    });

    it('erro se ordem não encontrada', async () => {
      const soRepo = makeSoRepo({ findById: jest.fn().mockResolvedValue(null) });
      expect(await makeValidator({}, { soRepo }).validateDelete('nao-existe')).toContain('Ordem de serviço não encontrada');
    });

    it('erro se ordem já está deletada', async () => {
      const soRepo = makeSoRepo({ findById: jest.fn().mockResolvedValue({ id: 'so1', deletedAt: new Date() }) });
      expect(await makeValidator({}, { soRepo }).validateDelete('so1')).toContain('Ordem de serviço já está deletada');
    });
  });

  describe('validateSetMechanic()', () => {
    it('retorna vazio para dados válidos', async () => {
      const v = makeValidator({ mechanicId: 'm1' });
      expect(await v.validateSetMechanic('so1')).toEqual([]);
    });

    it('erro se mechanicId ausente', async () => {
      const v = makeValidator({ mechanicId: '' });
      expect(await v.validateSetMechanic('so1')).toContain('mechanicId é obrigatório e deve ser uma string não vazia.');
    });

    it('erro se ordem não encontrada', async () => {
      const soRepo = makeSoRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = makeValidator({ mechanicId: 'm1' }, { soRepo });
      expect(await v.validateSetMechanic('nao-existe')).toContain('Ordem de serviço não encontrada');
    });

    it('erro se mecânico não encontrado', async () => {
      const mechRepo = makeMechanicRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = makeValidator({ mechanicId: 'm-inexistente' }, { mechanicRepo: mechRepo });
      expect(await v.validateSetMechanic('so1')).toContain('Mecânico não encontrado.');
    });
  });

  describe('validateDefineStatus()', () => {
    it('retorna vazio para transição válida', async () => {
      const v = makeValidator({});
      expect(await v.validateDefineStatus('so1', 'IN_DIAGNOSIS')).toEqual([]);
    });

    it('erro se ordem não encontrada', async () => {
      const soRepo = makeSoRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = makeValidator({}, { soRepo });
      expect(await v.validateDefineStatus('nao-existe', 'IN_DIAGNOSIS')).toContain('Ordem de serviço não encontrada');
    });

    it('erro se status é inválido', async () => {
      const v = makeValidator({});
      const errors = await v.validateDefineStatus('so1', 'STATUS_INVALIDO');
      expect(errors.some(e => e.includes('Status inválido'))).toBe(true);
    });

    it('erro se status já é o atual', async () => {
      const v = makeValidator({});
      const errors = await v.validateDefineStatus('so1', 'RECEIVED');
      expect(errors).toContain('O status informado já condiz com o status atual da ordem de serviço.');
    });

    it('erro ao tentar definir status válido quando ordem já está finalizada', async () => {
      const soRepo = makeSoRepo({ findById: jest.fn().mockResolvedValue({ id: 'so1', status: 'FINISHED', deletedAt: null, services: [] }) });
      const v = makeValidator({}, { soRepo });
      const errors = await v.validateDefineStatus('so1', 'RECEIVED');
      expect(errors).toContain('O status atual da ordem de serviço está finalizada, não é possível definir o status como pendente.');
    });

    it('valida recursos quando status é WAITING_APPROVAL com recurso insuficiente', async () => {
      const soRepo = makeSoRepo({
        findById: jest.fn().mockResolvedValue({
          id: 'so1', status: 'RECEIVED', deletedAt: null,
          services: [{
            service: {
              serviceResources: [{ resourceId: 'r1', quantity: 10 }],
            },
          }],
        }),
      });
      const inventoryRepo = makeInventoryRepo({
        findManyByCondition: jest.fn().mockResolvedValue([{ resourceId: 'r1', quantity: 2 }]),
      });
      const v = makeValidator({}, { soRepo, inventoryRepo });
      const errors = await v.validateDefineStatus('so1', 'WAITING_APPROVAL');
      expect(errors.some(e => e.includes('Recurso insuficiente'))).toBe(true);
    });

    it('sem erros quando status é WAITING_APPROVAL com estoque suficiente', async () => {
      const soRepo = makeSoRepo({
        findById: jest.fn().mockResolvedValue({
          id: 'so1', status: 'RECEIVED', deletedAt: null,
          services: [{
            service: {
              serviceResources: [{ resourceId: 'r1', quantity: 5 }],
            },
          }],
        }),
      });
      const inventoryRepo = makeInventoryRepo({
        findManyByCondition: jest.fn().mockResolvedValue([{ resourceId: 'r1', quantity: 10 }]),
      });
      const v = makeValidator({}, { soRepo, inventoryRepo });
      const errors = await v.validateDefineStatus('so1', 'WAITING_APPROVAL');
      expect(errors).toEqual([]);
    });
  });

  describe('validateListByClient()', () => {
    it('retorna vazio para clientId válido', async () => {
      const v = makeValidator({});
      expect(await v.validateListByClient('c1')).toEqual([]);
    });

    it('erro se clientId ausente', async () => {
      const v = makeValidator({});
      expect(await v.validateListByClient('')).toContain('clientId é obrigatório e deve ser uma string não vazia.');
    });

    it('erro se clientId é null', async () => {
      const v = makeValidator({});
      expect(await v.validateListByClient(null)).toContain('clientId é obrigatório e deve ser uma string não vazia.');
    });

    it('erro se cliente não encontrado', async () => {
      const clientRepo = makeClientRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = makeValidator({}, { clientRepo });
      expect(await v.validateListByClient('nao-existe')).toContain('Cliente não encontrado.');
    });
  });

  describe('validateResources()', () => {
    it('erro quando inventário não existe para o recurso', async () => {
      const serviceOrder = {
        services: [{ service: { serviceResources: [{ resourceId: 'r1', quantity: 3 }] } }],
      };
      const inventoryRepo = makeInventoryRepo({
        findManyByCondition: jest.fn().mockResolvedValue([]),
      });
      const v = makeValidator({}, { inventoryRepo });
      await v.validateResources(serviceOrder);
      expect(v.errors.some(e => e.includes('disponível 0'))).toBe(true);
    });

    it('agrega quantidades de recursos repetidos entre serviços', async () => {
      const serviceOrder = {
        services: [
          { service: { serviceResources: [{ resourceId: 'r1', quantity: 3 }] } },
          { service: { serviceResources: [{ resourceId: 'r1', quantity: 3 }] } },
        ],
      };
      const inventoryRepo = makeInventoryRepo({
        findManyByCondition: jest.fn().mockResolvedValue([{ resourceId: 'r1', quantity: 5 }]),
      });
      const v = makeValidator({}, { inventoryRepo });
      await v.validateResources(serviceOrder);
      expect(v.errors.some(e => e.includes('necessário 6'))).toBe(true);
    });
  });
});
