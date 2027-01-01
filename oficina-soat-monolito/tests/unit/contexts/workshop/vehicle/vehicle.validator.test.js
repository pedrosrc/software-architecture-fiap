import { VehicleValidator } from '../../../../../src/contexts/workshop/vehicle/application/validators/vehicle.validator.js';

const makeVehicleRepo = (overrides = {}) => ({
  findById: jest.fn().mockResolvedValue({ id: 'v1' }),
  hasOpenOrders: jest.fn().mockResolvedValue(false),
  findByVin: jest.fn().mockResolvedValue(null),
  findByLicensePlate: jest.fn().mockResolvedValue(null),
  findByClientId: jest.fn().mockResolvedValue([]),
  findByIdIncludeDeleted: jest.fn().mockResolvedValue({ id: 'v1', deletedAt: new Date() }),
  ...overrides,
});

const makeClientRepo = (overrides = {}) => ({
  findById: jest.fn().mockResolvedValue({ id: 'c1' }),
  ...overrides,
});

const validData = {
  make: 'Toyota', model: 'Corolla', year: 2020,
  vin: 'VIN123456', licensePlate: 'ABC1234', clientId: 'c1',
};

describe('VehicleValidator', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('validateBase()', () => {
    it('retorna vazio para dados válidos', async () => {
      const v = new VehicleValidator(validData, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateBase()).toEqual([]);
    });

    it('erro se make ausente', async () => {
      const v = new VehicleValidator({ ...validData, make: '' }, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateBase()).toContain('Marca é obrigatória');
    });

    it('erro se model ausente', async () => {
      const v = new VehicleValidator({ ...validData, model: null }, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateBase()).toContain('Modelo é obrigatório');
    });

    it('erro se year inválido', async () => {
      const v = new VehicleValidator({ ...validData, year: 1800 }, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateBase()).toContain('Ano é inválido');
    });

    it('erro se year ausente', async () => {
      const v = new VehicleValidator({ ...validData, year: null }, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateBase()).toContain('Ano é inválido');
    });

    it('erro se vin ausente', async () => {
      const v = new VehicleValidator({ ...validData, vin: null }, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateBase()).toContain('VIN é obrigatório');
    });

    it('erro se licensePlate ausente', async () => {
      const v = new VehicleValidator({ ...validData, licensePlate: null }, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateBase()).toContain('Placa é obrigatória');
    });

    it('erro se clientId ausente', async () => {
      const v = new VehicleValidator({ ...validData, clientId: null }, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateBase()).toContain('ID do cliente é obrigatório');
    });

    it('erro se cliente não existe', async () => {
      const clientRepo = makeClientRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = new VehicleValidator(validData, makeVehicleRepo(), clientRepo);
      expect(await v.validateBase()).toContain('Cliente não existente');
    });
  });

  describe('validateCreate()', () => {
    it('retorna vazio para dados válidos', async () => {
      const v = new VehicleValidator(validData, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateCreate()).toEqual([]);
    });

    it('para validação se clientId/vin/licensePlate ausentes', async () => {
      const data = { ...validData, clientId: null, vin: null, licensePlate: null };
      const v = new VehicleValidator(data, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateCreate()).toContain('É obrigatório informar clientId, vin e licensePlate');
    });

    it('erro se VIN já existe', async () => {
      const vRepo = makeVehicleRepo({ findByVin: jest.fn().mockResolvedValue({ id: 'outro' }) });
      const v = new VehicleValidator(validData, vRepo, makeClientRepo());
      expect(await v.validateCreate()).toContain('VIN já existe');
    });

    it('erro se placa já existe', async () => {
      const vRepo = makeVehicleRepo({ findByLicensePlate: jest.fn().mockResolvedValue({ id: 'outro' }) });
      const v = new VehicleValidator(validData, vRepo, makeClientRepo());
      expect(await v.validateCreate()).toContain('Placa já existe');
    });

    it('erro se licensePlate inválida', async () => {
      const data = { ...validData, licensePlate: 'INVALIDA999' };
      const v = new VehicleValidator(data, makeVehicleRepo(), makeClientRepo());
      const errors = await v.validateCreate();
      expect(errors.some(e => e.includes('inválida'))).toBe(true);
    });
  });

  describe('validateUpdate()', () => {
    it('retorna vazio para atualização válida', async () => {
      const v = new VehicleValidator({ make: 'Honda' }, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateUpdate('v1')).toEqual([]);
    });

    it('erro se veículo não encontrado', async () => {
      const vRepo = makeVehicleRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = new VehicleValidator(validData, vRepo, makeClientRepo());
      expect(await v.validateUpdate('nao-existe')).toContain('Veículo não encontrado');
    });

    it('erro se VIN já existe em outro veículo', async () => {
      const vRepo = makeVehicleRepo({
        findById: jest.fn().mockResolvedValue({ id: 'v1' }),
        findByVin: jest.fn().mockResolvedValue({ id: 'outro' }),
      });
      const v = new VehicleValidator({ vin: 'VIN123456' }, vRepo, makeClientRepo());
      expect(await v.validateUpdate('v1')).toContain('VIN já existe em outro veículo');
    });

    it('não erra quando VIN pertence ao mesmo veículo', async () => {
      const vRepo = makeVehicleRepo({
        findById: jest.fn().mockResolvedValue({ id: 'v1' }),
        findByVin: jest.fn().mockResolvedValue({ id: 'v1' }),
      });
      const v = new VehicleValidator({ vin: 'VIN123456' }, vRepo, makeClientRepo());
      expect(await v.validateUpdate('v1')).not.toContain('VIN já existe em outro veículo');
    });

    it('erro se placa já existe em outro veículo', async () => {
      const vRepo = makeVehicleRepo({
        findById: jest.fn().mockResolvedValue({ id: 'v1' }),
        findByLicensePlate: jest.fn().mockResolvedValue({ id: 'outro' }),
      });
      const v = new VehicleValidator({ licensePlate: 'ABC1234' }, vRepo, makeClientRepo());
      expect(await v.validateUpdate('v1')).toContain('Placa já existe em outro veículo');
    });

    it('não erra quando placa pertence ao mesmo veículo', async () => {
      const vRepo = makeVehicleRepo({
        findById: jest.fn().mockResolvedValue({ id: 'v1' }),
        findByLicensePlate: jest.fn().mockResolvedValue({ id: 'v1' }),
      });
      const v = new VehicleValidator({ licensePlate: 'ABC1234' }, vRepo, makeClientRepo());
      expect(await v.validateUpdate('v1')).not.toContain('Placa já existe em outro veículo');
    });

    it('erro se licensePlate inválida no update', async () => {
      const vRepo = makeVehicleRepo({ findById: jest.fn().mockResolvedValue({ id: 'v1' }) });
      const v = new VehicleValidator({ licensePlate: 'PLACA-INVALIDA' }, vRepo, makeClientRepo());
      const errors = await v.validateUpdate('v1');
      expect(errors.some(e => e.includes('inválida'))).toBe(true);
    });
  });

  describe('validateClient()', () => {
    it('erro quando cliente não existe', async () => {
      const cRepo = makeClientRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = new VehicleValidator({}, makeVehicleRepo(), cRepo);
      await v.validateClient('nao-existe');
      expect(v.errors).toContain('Cliente não existente');
    });
  });

  describe('validateRestore()', () => {
    it('retorna vazio quando veículo está deletado', async () => {
      const v = new VehicleValidator({}, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateRestore('v1')).toEqual([]);
    });

    it('erro se veículo não encontrado', async () => {
      const vRepo = makeVehicleRepo({ findByIdIncludeDeleted: jest.fn().mockResolvedValue(null) });
      const v = new VehicleValidator({}, vRepo, makeClientRepo());
      expect(await v.validateRestore('nao-existe')).toContain('Veículo não encontrado');
    });

    it('erro se veículo não está deletado', async () => {
      const vRepo = makeVehicleRepo({
        findByIdIncludeDeleted: jest.fn().mockResolvedValue({ id: 'v1', deletedAt: null }),
      });
      const v = new VehicleValidator({}, vRepo, makeClientRepo());
      expect(await v.validateRestore('v1')).toContain('Veículo não está deletado');
    });
  });

  describe('validateDelete()', () => {
    it('retorna vazio quando veículo existe', async () => {
      const v = new VehicleValidator({}, makeVehicleRepo(), makeClientRepo());
      expect(await v.validateDelete('v1')).toEqual([]);
    });

    it('recusa veículo com ordem em andamento', async () => {
      const vRepo = makeVehicleRepo({ hasOpenOrders: jest.fn().mockResolvedValue(true) });
      const v = new VehicleValidator({}, vRepo, makeClientRepo());
      expect(await v.validateDelete('v1')).toEqual([expect.stringContaining('ordem de serviço em andamento')]);
    });

    it('erro se veículo não encontrado', async () => {
      const vRepo = makeVehicleRepo({ findById: jest.fn().mockResolvedValue(null) });
      const v = new VehicleValidator({}, vRepo, makeClientRepo());
      expect(await v.validateDelete('nao-existe')).toContain('Veículo não encontrado');
    });
  });
});
