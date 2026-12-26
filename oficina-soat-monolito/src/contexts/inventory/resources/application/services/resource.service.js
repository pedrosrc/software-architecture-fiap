import logger from '../../../../../shared/observability/logger.js'
import { ResourceValidator } from '../validators/resource.validator.js';
import { pick } from '../../../../../shared/domain/pick.js';

const WRITABLE_FIELDS = ['name', 'description', 'price'];

export class ResourceService {
  constructor(resourceRepository) {
    this.resourceRepository = resourceRepository;
  }

  async create(data){
    try {
      const validator = new ResourceValidator(data, this.resourceRepository);
      const errors = await validator.validateCreate(data);

      if (errors.length > 0) {
        return { errors };
      }

      const resource = await this.resourceRepository.create(pick(data, WRITABLE_FIELDS));
      return { resource };  
    } catch (error) {
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async list(){
    try {  
      const resources = await this.resourceRepository.findAll();
      return { resources };
    } catch (error) {
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async get(id){
    try {
      const validator = new ResourceValidator({}, this.resourceRepository);
      const errors = await validator.validateGet(id);

      if (errors.length > 0) {
        return { errors };
      }

      const resource = await this.resourceRepository.findById(id);
      if (!resource) {
        return { errors: ["Recurso não encontrado"] };
      }
      return { resource };
    } catch (error) {
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async update(id, data){
    try {
      const validator = new ResourceValidator(data, this.resourceRepository);
      const errors = await validator.validateUpdate(id);

      if (errors.length > 0) {
        return { errors };
      }

      const resource = await this.resourceRepository.update(id, pick(data, WRITABLE_FIELDS));
      return { resource };    
    } catch (error) {
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async delete(id){
    try {
      const validator = new ResourceValidator({}, this.resourceRepository);
      const errors = await validator.validateDelete(id);
      if (errors.length > 0) {
        return { errors };
      }

      await this.resourceRepository.softDelete(id);    
      return { errors }
    } catch (error) {
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async restore(id){
    try {
      const validator = new ResourceValidator({}, this.resourceRepository);
      const errors = await validator.validateRestore(id);

      if (errors.length > 0) return { errors };

      const resource = await this.resourceRepository.update(id, { deletedAt: null });
      return { resource };    
    } catch (error) {
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }
}