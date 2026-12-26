import logger from '../../../../../shared/observability/logger.js'
import { ServiceValidator } from '../validators/service.validator.js';
import { runInTransaction } from '../../../../../shared/database/transaction.js';
import { pick } from '../../../../../shared/domain/pick.js';
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

const WRITABLE_FIELDS = ['name', 'description', 'price', 'resources'];

export class ServicesService {
  constructor(serviceRepo, resourceRepo) {
    this.serviceRepository = serviceRepo;
    this.resourceRepository = resourceRepo;
  }

  async create(data) {
    try {
      const validator = new ServiceValidator(data, this.serviceRepository, this.resourceRepository);
      const errors = await validator.validateCreate();

      if (errors.length > 0) {
        return { errors };
      }

      const service = await runInTransaction(() => this.serviceRepository.create(pick(data, WRITABLE_FIELDS)));
      return { service };
    }catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async get(id) {
    try {
      const service = await this.serviceRepository.findById(id);
      if (!service) {
        return { errors: ['Serviço não encontrado'] };
      }
      return { service };
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async list() {
    try {
      const services = await this.serviceRepository.findAll();
      return { services };
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async update(id, data) {
    try {
      const validator = new ServiceValidator(data, this.serviceRepository, this.resourceRepository);
      const errors = await validator.validateUpdate(id);

      if (errors.length > 0) {
        return { errors };
      }

      const service = await runInTransaction(() => this.serviceRepository.update(id, pick(data, WRITABLE_FIELDS)));
      return { service };
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async restore(id) {
    try {
      const validator = new ServiceValidator({}, this.serviceRepository, this.resourceRepository);
      const errors = await validator.validateRestore(id);

      if (errors.length > 0) {
        return { errors };
      }

      const service = await this.serviceRepository.restore(id);
      if (!service) {
        return { errors: ['Serviço não encontrado'] };
      }
      return { service };
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    } 
  }

  async delete(id) {
    try {
      const validator = new ServiceValidator({}, this.serviceRepository, this.resourceRepository);
      const errors = await validator.validateDelete(id);

      if (errors.length > 0) {
        return { errors };
      }
      
      const result = await this.serviceRepository.delete(id);
      if (!result) {
        return { errors: ['Serviço não encontrado'] };
      }
      return {};
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }
}