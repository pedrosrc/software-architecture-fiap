import { Plate } from '../../domain/value-objects/plate.vo.js';
import { VehicleValidator } from "../validators/vehicle.validator.js";
import { whenOwned } from '../../../../../shared/auth/ownership.js';
import { runInTransaction } from '../../../../../shared/database/transaction.js';
import { pick } from '../../../../../shared/domain/pick.js';

const OWNER_FIELDS = ['make', 'model', 'year', 'vin', 'licensePlate'];
const STAFF_FIELDS = [...OWNER_FIELDS, 'clientId'];
const NOT_FOUND = 'Veículo não encontrado';

function allowedVehicleData(input, keys) {
  const data = pick(input, keys);
  if (typeof data.licensePlate === 'string' && Plate.isValid(Plate.clean(data.licensePlate))) {
    data.licensePlate = Plate.clean(data.licensePlate);
  }
  return data;
}

export class VehicleService {
  constructor(vehicleRepository, clientRepository) {
    this.vehicleRepository = vehicleRepository;
    this.clientRepository = clientRepository;
  }

  async create(input, scope = null) {
    const data = allowedVehicleData(input, STAFF_FIELDS);
    if (!scope) return this.createValidated(data);

    return runInTransaction(async () => {
      const owner = await this.clientRepository.lockOwnedByUser(scope);
      if (!owner) return { errors: ["Cliente não encontrado"], notFound: true };
      return this.createValidated({ ...data, clientId: owner.id });
    });
  }

  async createValidated(data) {
    const validator = new VehicleValidator(data, this.vehicleRepository, this.clientRepository);
    const errors = await validator.validateCreate();

    if (errors && errors.length > 0) return { errors };

    const vehicle = await this.vehicleRepository.create(data);
    return { vehicle };
  }

  async get(id, scope = null) {
    const vehicle = scope
      ? await this.vehicleRepository.findOwned(id, scope)
      : await this.vehicleRepository.findById(id);
    if (!vehicle) {
      return { errors: [NOT_FOUND] };
    }
    return { vehicle };
  }

  async list(scope = null) {
    const vehicles = await this.vehicleRepository.findAll(scope);
    return { vehicles };
  }

  async update(id, input, scope = null) {
    const data = allowedVehicleData(input, scope ? OWNER_FIELDS : STAFF_FIELDS);
    const lock = (owner) => this.vehicleRepository.lockOwned(id, owner);

    return whenOwned(scope, { lock, message: NOT_FOUND }, async () => {
      const validator = new VehicleValidator(data, this.vehicleRepository, this.clientRepository);
      const errors = await validator.validateUpdate(id);

      if (errors && errors.length > 0) return { errors };

      const vehicle = await this.vehicleRepository.update(id, data);
      return { vehicle };
    });
  }

  async restore(id) {
    const validator = new VehicleValidator({}, this.vehicleRepository, this.clientRepository);
    const errors = await validator.validateRestore(id);

    if (errors && errors.length > 0) return { errors };

    const vehicle = await this.vehicleRepository.restore(id);
    return { vehicle };
  }

  async checkCreate(input, scope) {
    const owner = await this.clientRepository.lockOwnedByUser(scope);
    if (!owner) return { errors: ["Cliente não encontrado"], notFound: true };
    const data = allowedVehicleData(input, OWNER_FIELDS);
    const validator = new VehicleValidator({ ...data, clientId: owner.id }, this.vehicleRepository, this.clientRepository);
    const errors = await validator.validateCreate();
    return errors.length > 0 ? { errors } : { data };
  }

  async checkUpdate(id, input, scope) {
    const vehicle = await this.vehicleRepository.findOwned(id, scope);
    if (!vehicle) return { errors: [NOT_FOUND], notFound: true };
    const data = allowedVehicleData(input, OWNER_FIELDS);
    const validator = new VehicleValidator(data, this.vehicleRepository, this.clientRepository);
    const errors = await validator.validateUpdate(id);
    return errors.length > 0 ? { errors } : { vehicle, data };
  }

  async checkDelete(id, scope) {
    const vehicle = await this.vehicleRepository.findOwned(id, scope);
    if (!vehicle) return { errors: [NOT_FOUND], notFound: true };
    const validator = new VehicleValidator({}, this.vehicleRepository, this.clientRepository);
    const errors = await validator.validateDelete(id);
    return errors.length > 0 ? { errors } : { vehicle };
  }

  async delete(id, scope = null) {
    const lock = (owner) => this.vehicleRepository.lockOwned(id, owner);

    return whenOwned(scope, { lock, message: NOT_FOUND }, async () => {
      const validator = new VehicleValidator({}, this.vehicleRepository, this.clientRepository);
      const errors = await validator.validateDelete(id);
      if (errors && errors.length > 0) return { errors };
      await this.vehicleRepository.softDelete(id);
      return { errors };
    });
  }
}
