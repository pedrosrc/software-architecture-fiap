import { currentStatus } from "../../domain/current_status.js";
import { validStatuses, finishedStatuses } from "../../domain/constants/service_order.constants.js";

const ACCEPTANCE_REQUIRED = ['IN_PROGRESS', 'FINISHED', 'DELIVERED'];

export class ServiceOrderValidator {
  constructor(data, serviceOrderRepository, serviceRepository, mechanicRepository, vehicleRepository, clientRepository, inventoryRepository) {
    this.data = data || {};
    this.serviceOrderRepository = serviceOrderRepository;
    this.serviceRepository = serviceRepository;
    this.mechanicRepository = mechanicRepository;
    this.vehicleRepository = vehicleRepository;
    this.clientRepository = clientRepository;
    this.inventoryRepository = inventoryRepository;
    this.errors = [];
  }

  async validateCreatePresence(){
    const { services, status, description, 
            createdAt, deletedAt, updatedAt,
            proposalId, vehicleId
          } = this.data;

    if(!services || (!Array.isArray(services) || services.length === 0)){
      this.errors.push('services é obrigatório e deve ser um array não vazio.');
    } else if (new Set(services).size !== services.length) {
      this.errors.push('services não pode conter serviços repetidos.');
    }

    if(status){
      this.errors.push('Não é possível definir o status ao criar uma ordem de serviço, atualize a ordem após a criação para alterar o status.');
    }

    if (!description || typeof description !== 'string' || description.trim() === '') {
      this.errors.push('description é obrigatório e deve ser uma string não vazia.');
    }

    if (createdAt || updatedAt || deletedAt) {
      let fieldNames = [];
      if (createdAt) fieldNames.push('createdAt');
      if (updatedAt) fieldNames.push('updatedAt');
      if (deletedAt) fieldNames.push('deletedAt');
      this.errors.push(`Não é possível definir o ${fieldNames.join(', ')} ao criar uma ordem de serviço.`);
    }

    if (proposalId) {
      this.errors.push('Não é possível definir a proposta ao criar uma ordem de serviço.');
    }

    if (!vehicleId || typeof vehicleId !== 'string' || vehicleId.trim() === '') {
      this.errors.push('vehicleId é obrigatório e deve ser uma string não vazia.');
    }

  }

  async validateUpdatePresence(){
    const { services, createdAt,
            deletedAt, updatedAt, proposalId,
            mechanicId } = this.data;

    if(this.data.status){
      this.errors.push('Não é possível alterar o status por este meio. Utilize o endpoint defineStatus.');
    }

    if(proposalId){
      this.errors.push('Não é possível alterar a proposta de uma ordem de serviço.');
    }

    if(mechanicId){
      this.errors.push('Não é possível alterar o mecânico por este meio. Utilize o endpoint específico para atribuir um mecânico.');
    }

    if (createdAt || updatedAt || deletedAt) {
      let fieldNames = [];
      if (createdAt) fieldNames.push('createdAt');
      if (updatedAt) fieldNames.push('updatedAt');
      if (deletedAt) fieldNames.push('deletedAt');
      this.errors.push(`Não é possível definir o ${fieldNames.join(', ')} ao criar uma ordem de serviço.`);
    }

    if (services && (!Array.isArray(services) || services.length === 0)) {
      this.errors.push('services deve ser um array não vazio.');
    } else if (services && new Set(services).size !== services.length) {
      this.errors.push('services não pode conter serviços repetidos.');
    }
  }

  async validateCreate() {
    await this.validateCreatePresence();
    if(this.errors.length > 0) return this.errors;

    const { services,  mechanicId, vehicleId, createProposal } = this.data;

    if(createProposal){
      if(typeof createProposal !== 'boolean'){
        this.errors.push('Informe um valor booleano para o parametro createProposal')
      }
    }

    if (mechanicId) {
      const mech = await this.mechanicRepository.findById(mechanicId);
      if (!mech) {
        this.errors.push('Mecânico não encontrado.');
      }
    }

    if(vehicleId){
      const vehicle = await this.vehicleRepository.findById(vehicleId);
      if(!vehicle || vehicle.deletedAt){
        this.errors.push('Veículo não encontrado.');
      }
    }

    for (const serviceId of services) {
      const service = await this.serviceRepository.findById(serviceId);
      if (!service || service.deletedAt) {
        this.errors.push(`Serviço com ID ${serviceId} não encontrado.`);
      }
    }

    return this.errors;
  }

  async validateUpdate(id) {
    await this.validateUpdatePresence();
    if(this.errors.length > 0) return this.errors;

    const { services, vehicleId } = this.data;
    let vehicle;

    if(vehicleId){
      vehicle = await this.vehicleRepository.findById(vehicleId);
      if(!vehicle || vehicle.deletedAt){
        this.errors.push('Veículo não encontrado.');
      }
    }

    const serviceOrder = await this.serviceOrderRepository.findById(id);
    if (!serviceOrder) {
      this.errors.push('Ordem de serviço não encontrada');
      return this.errors;
    }

    const decided = ['ACCEPTED', 'REFUSED'].includes(serviceOrder.proposal?.status);
    if (decided && (services || vehicleId)) {
      this.errors.push('Não é possível alterar serviços ou veículo de uma ordem com orçamento decidido.');
      return this.errors;
    }

    if (serviceOrder.proposal && vehicle && vehicle.clientId !== serviceOrder.proposal.clientId) {
      this.errors.push('O veículo deve pertencer ao cliente do orçamento desta ordem de serviço.');
    }

    if (services) {
      if (serviceOrder.stockReservedAt) {
        this.errors.push('Não é possível alterar os serviços após a reserva de estoque.');
        return this.errors;
      }
      for (const serviceId of services) {
        const service = await this.serviceRepository.findById(serviceId);
        if (!service) {
          this.errors.push(`Serviço com ID ${serviceId} não encontrado.`);
        }
      }
    }

    return this.errors;
  }

  async validateRestore(id) {
    const serviceOrder = await this.serviceOrderRepository.findById(id);
    if (!serviceOrder) {
      this.errors.push('Ordem de serviço não encontrada');
    } else if (!serviceOrder.deletedAt) {
      this.errors.push('Ordem de serviço não está deletada');
    } else if (['ACCEPTED', 'REFUSED'].includes(serviceOrder.proposal?.status)) {
      this.errors.push('Não é possível restaurar uma ordem de serviço com orçamento já decidido.');
    }
    return this.errors;
  }

  async validateDelete(id) {
    const serviceOrder = await this.serviceOrderRepository.findById(id);
    if (!serviceOrder) {
      this.errors.push('Ordem de serviço não encontrada');
    } else if (serviceOrder.deletedAt) {
      this.errors.push('Ordem de serviço já está deletada');
    } else if (serviceOrder.stockReservedAt && !['FINISHED', 'DELIVERED'].includes(currentStatus(serviceOrder.status))) {
      this.errors.push('A ordem de serviço possui estoque reservado. Cancele-a antes de excluir.');
    }
    return this.errors;
  }

  async validateSetMechanic(id) {
    const { mechanicId } = this.data;

    if (!mechanicId || typeof mechanicId !== 'string' || mechanicId.trim() === '') {
      this.errors.push('mechanicId é obrigatório e deve ser uma string não vazia.');
      return this.errors;
    }

    const serviceOrder = await this.serviceOrderRepository.findById(id);
    if (!serviceOrder) {
      this.errors.push('Ordem de serviço não encontrada');
      return this.errors;
    }

    const mechanic = await this.mechanicRepository.findById(mechanicId);
    if (!mechanic) {
      this.errors.push('Mecânico não encontrado.');
    }

    return this.errors;
  }

  async validateDefineStatus(id, status) {
    const serviceOrder = await this.serviceOrderRepository.findById(id);
    if (!serviceOrder || serviceOrder.deletedAt) {
      this.errors.push('Ordem de serviço não encontrada');
      return this.errors;
    }

    if (!status || typeof status !== 'string' || (!validStatuses.includes(status) && !finishedStatuses.includes(status))) {
      this.errors.push(`Status inválido. Valores permitidos: ${[...validStatuses, ...finishedStatuses].join(', ')}.`);
      return this.errors;
    }

    const current = currentStatus(serviceOrder.status);
    const delivering = current === 'FINISHED' && status === 'DELIVERED';

    if (status === current) {
      this.errors.push("O status informado já condiz com o status atual da ordem de serviço.");
    } else if (finishedStatuses.includes(current) && validStatuses.includes(status)) {
      this.errors.push("O status atual da ordem de serviço está finalizada, não é possível definir o status como pendente.");
    } else if (finishedStatuses.includes(current) && !delivering) {
      this.errors.push(`Uma ordem de serviço com status ${current} não pode passar para ${status}.`);
    } else if (serviceOrder.proposal && serviceOrder.proposal.status !== 'ACCEPTED' && ACCEPTANCE_REQUIRED.includes(status)) {
      this.errors.push("O orçamento desta ordem de serviço ainda não foi aceito.");
    } else if (status === 'DELIVERED' && !delivering) {
      this.errors.push("Somente ordens de serviço com status FINISHED podem ser entregues.");
    } else if (status === 'WAITING_APPROVAL' && ['ACCEPTED', 'REFUSED'].includes(serviceOrder.proposal?.status)) {
      this.errors.push("O orçamento desta ordem de serviço já foi decidido.");
    } else if (['WAITING_APPROVAL', 'FINISHED'].includes(status) && !serviceOrder.stockReservedAt) {
      await this.validateResources(serviceOrder);
    }

    return this.errors;
  }

  async validateListByClient(clientId) {
    if (!clientId || typeof clientId !== 'string' || clientId.trim() === '') {
      this.errors.push('clientId é obrigatório e deve ser uma string não vazia.');
      return this.errors;
    }

    const client = await this.clientRepository.findById(clientId);
    if (!client) {
      this.errors.push('Cliente não encontrado.');
    }

    return this.errors;
  }

  async validateResources(serviceOrder){
    const resourceMap = {};
    for (const serviceOrderObject of serviceOrder.services) {
      for (const serviceResource of serviceOrderObject.service.serviceResources) {
        if(!resourceMap[serviceResource.resourceId]) resourceMap[serviceResource.resourceId] = 0;
        resourceMap[serviceResource.resourceId] += serviceResource.quantity;
      }
    }

    const resourceIds = Object.keys(resourceMap);
    const inventories = await this.inventoryRepository.findManyByCondition({
      where: { resourceId: { in: resourceIds } }
    })

    for(const resourceId of resourceIds) {
      const required = resourceMap[resourceId];
      const inventory = inventories.find(inv => inv.resourceId === resourceId);
      if(!inventory || inventory.quantity < required) {
        this.errors.push(
          `Recurso insuficiente em estoque: recurso ${resourceId} necessário ${required}, disponível ${inventory ? inventory.quantity : 0}.`
        );
      }
    }
  }
}