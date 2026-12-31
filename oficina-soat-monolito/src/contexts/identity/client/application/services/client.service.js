import logger from '../../../../../shared/observability/logger.js'
import { ClientValidator } from "../validators/client.validator.js";
import { whenOwned } from '../../../../../shared/auth/ownership.js';
import { pick } from '../../../../../shared/domain/pick.js';
import { rethrowConflict } from '../../../../../shared/database/conflict.js'
import { ClientProfileValidator } from '../validators/client-profile.validator.js'
import { DOCUMENT_IN_USE_MESSAGE, PROFILE_EXISTS_MESSAGE } from '../../domain/constants/client.constants.js'

const PROFILE_FIELDS = ['phone', 'document', 'address'];
const CREATE_FIELDS = ['phone', 'document', 'documentType', 'user', 'address'];
const UPDATE_FIELDS = ['phone', 'document', 'documentType', 'address'];
const USER_FIELDS = ['name', 'email', 'password'];
const ADDRESS_FIELDS = ['street', 'number', 'complement', 'neighborhood', 'city', 'state', 'zipCode', 'country'];
const NOT_FOUND = 'Cliente não encontrado';
const STAFF_ONLY_FIELDS = ['document', 'documentType'];
const STAFF_ONLY_MESSAGE = 'Documento e tipo de documento só podem ser alterados por um administrador';

function allowedClientData(input, keys) {
  const data = pick(input, keys);
  if (data.user) data.user = pick(data.user, USER_FIELDS);
  if (data.address) data.address = pick(data.address, ADDRESS_FIELDS);
  return data;
}

export class ClientService{
  constructor(clientRepository, userRepository) {
    this.clientRepository = clientRepository;
    this.userRepository = userRepository;
  }

  async get(clientId, scope = null){
    const validator = new ClientValidator(this.userRepository, this.clientRepository, {});
    try{
      if (scope) {
        const owned = await this.clientRepository.findOwned(clientId, scope);
        return owned ? { client: owned } : { errors: ['Client não encontrado'] };
      }

      const errors = await validator.validateGet(clientId);
      if (errors.length > 0) return { errors };

      const client = await this.clientRepository.findById(clientId);
      return { client };
    }catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async getOwn(userId) {
    const client = await this.clientRepository.findByUserId(userId);
    return client && !client.deletedAt ? { client } : { errors: [NOT_FOUND] };
  }

  async createOwn(userId, dataForm) {
    const profile = allowedClientData(dataForm, PROFILE_FIELDS);
    try {
      if (await this.clientRepository.findByUserId(userId)) return { errors: [PROFILE_EXISTS_MESSAGE] };

      const errors = await new ClientProfileValidator(this.clientRepository).validate(profile);
      if (errors.length > 0) return { errors };

      return { client: await this.clientRepository.createForUser(userId, profile) };
    } catch (error) {
      rethrowConflict(error)
      if (error?.code !== 'P2002') throw error;
      const duplicatedDocument = String(error.meta?.target).includes('document');
      return { errors: [duplicatedDocument ? DOCUMENT_IN_USE_MESSAGE : PROFILE_EXISTS_MESSAGE] };
    }
  }

  async list() {
    try{
      const clients = await this.clientRepository.findAll();
      return { clients }; 
    }catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async create(dataForm){
    try{
      const clientValidator = new ClientValidator(this.userRepository, this.clientRepository, dataForm);
      const errors = await clientValidator.validateCreate();
      if (errors.length > 0) return { errors };

      const newClient = await this.clientRepository.create(allowedClientData(dataForm, CREATE_FIELDS));
      return { client: newClient };
    }catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async update(clientId, dataForm, scope = null){
    const lock = (owner) => this.clientRepository.lockOwned(clientId, owner);
    try{
      return await whenOwned(scope, { lock, message: NOT_FOUND }, async () => {
        if (scope && STAFF_ONLY_FIELDS.some((field) => dataForm?.[field] !== undefined)) {
          return { errors: [STAFF_ONLY_MESSAGE] };
        }

        const clientValidator = new ClientValidator(this.userRepository, this.clientRepository, dataForm);
        const errors = await clientValidator.validateUptade(clientId);
        if (errors.length > 0) return { errors };

        const updatedClient = await this.clientRepository.update(clientId, allowedClientData(dataForm, UPDATE_FIELDS));
        return { client: updatedClient };
      });
    }catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async restore(clientID){
    const clientValidator = new ClientValidator({}, this.clientRepository);
    try{
      const errors = await clientValidator.validateRestore(clientID);
      if (errors.length > 0) return { errors };
      const client = await this.clientRepository.findById(clientID);

      const clientRestored = await this.clientRepository.restore(clientID);
      await this.userRepository.restore(client.userId);
      
      return { client: clientRestored };
    }catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async delete(clientID, scope = null){
    const lock = (owner) => this.clientRepository.lockOwned(clientID, owner);
    try{
      return await whenOwned(scope, { lock, message: NOT_FOUND }, async () => {
        const clientValidator = new ClientValidator({}, this.clientRepository);
        const errors = await clientValidator.validateDelete(clientID);
        if (errors.length > 0) return { errors };
        const client = await this.clientRepository.findById(clientID);
        await this.clientRepository.softDelete(clientID);
        await this.userRepository.softDelete(client.userId);
        return {};
      });
    }catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async findByDocument(document, scope = null){
    const clientValidator = new ClientValidator({}, this.clientRepository);
    try{
      const errors = await clientValidator.validateFindByDocument(document);
      if (errors && errors.length > 0) return { errors };

      const client = scope
        ? await this.clientRepository.findByDocument(document, scope)
        : await this.clientRepository.findByDocument(document);
      if(!client) return { errors: [{ error: "Client not found" }]};
      return { client };
    }catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return { errors: [{ error: "Internal server error" }] };
    }
  }
}