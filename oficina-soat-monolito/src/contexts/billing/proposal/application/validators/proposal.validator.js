import { currentStatus } from "../../../../workshop/service_order/domain/current_status.js";
import { finishedStatuses } from "../../../../workshop/service_order/domain/constants/service_order.constants.js";
import { PROPOSAL_STATUS } from "../../domain/constants/proposal.constants.js";

export class ProposalValidator {
  constructor(data, proposalRepository, clientRepository, serviceOrderRepository){
    this.data = data || {};
    this.proposalRepository = proposalRepository;
    this.clientRepository = clientRepository;
    this.serviceOrderRepository = serviceOrderRepository;
    this.errors = [];
  }

  async validateBase(){
    const { title, description} = this.data;
    if (!title || typeof title !== 'string' || title.trim() === '') {
      this.errors.push('title é obrigatório e deve ser uma string não vazia.');
    }
    if (!description || typeof description !== 'string' || description.trim() === '') {
      this.errors.push('description é obrigatório e deve ser uma string não vazia.');
    }
    return this.errors;
  }

  async validateCreate(){
    await this.validateBase()
    if(this.errors.length > 0) return this.errors;
    const { clientId, serviceOrders } = this.data;

    if(clientId){
      const client = await this.clientRepository.findById(clientId);
      if(!client) this.errors.push('Não existe nenhum cliente com este clientId.')
    }else{
      this.errors.push('É obrigatório informar o clientId');
    }

    if(!serviceOrders || !Array.isArray(serviceOrders) || serviceOrders.length == 0){
      this.errors.push('É obrigatório informar ao menos 1 id de ordem de serviço e em formato válido.')
    }else{
      if (new Set(serviceOrders).size !== serviceOrders.length) this.errors.push('serviceOrders não pode conter ordens repetidas.')
      for (const serviceOrder of serviceOrders) {
        const order = await this.serviceOrderRepository.findById(serviceOrder);
        if (!order) {
          this.errors.push(`O ID ${serviceOrder} não corresponde a nenhuma ordem de serviço.`);
        } else {
          this.validateLinkable(order, serviceOrder, clientId);
        }
      }
    }

    return this.errors
  }

  async validateGet(id){
    if(id){
      const proposal = await this.proposalRepository.findById(id);
      if(!proposal) this.errors.push('O ID informado não corresponde a nenhum orçamento.')
    }else{
      this.errors.push('É obrigatório informar um ID.')
    }

    return this.errors;
  }

  async validateUpdate(id){
    const {title, description, clientId, totalAmount, serviceOrders, status } = this.data;
    let proposal;

    if(status){
      this.errors.push("Não é possível alterar o status por este meio. Utilize o endpoint updateStatus.");
    }

    if(totalAmount !== undefined || clientId !== undefined){
      this.errors.push("totalAmount e clientId são calculados a partir das ordens de serviço e não podem ser informados.");
    }

    if(id){
      proposal = await this.proposalRepository.findById(id);
      if(!proposal) this.errors.push("Não existe nenhum orçamento com o ID informado");
      else if(['ACCEPTED', 'REFUSED'].includes(proposal.status)) this.errors.push("Orçamentos já decididos não podem ser alterados.");
    }else{
      this.errors.push("É obrigatório informar um ID");
    }

    if(title && (typeof title !== 'string' || title.trim() === '')){
      this.errors.push("Titulo deve ser diferente de vazio e em formato válido.")
    }

    if(description && (typeof description !== 'string' || description.trim() === '')){
      this.errors.push("Descrição deve ser diferente de vazio e em formato válido.")
    }

    if (serviceOrders) await this.validateServiceOrders(serviceOrders, proposal?.clientId, id);
    

    return this.errors;
  }

  async validateUpdateStatus(id){
    const { status } = this.data;

    if(status && !PROPOSAL_STATUS.includes(status)){
      this.errors.push("O status informado não é válido.");
    }else if(!status){
      this.errors.push("É obrigatório informar o campo status");
    }else if(status === 'PENDING'){
      this.errors.push("A decisão do orçamento deve ser ACCEPTED ou REFUSED.");
    }

    if(id){
      const proposal = await this.proposalRepository.findById(id);
      if(!proposal) this.errors.push("Não existe nenhum orçamento com o ID informado");
      else if(['ACCEPTED', 'REFUSED'].includes(proposal.status)) this.errors.push("Este orçamento já foi decidido.");
    }else{
      this.errors.push("É obrigatório informar um ID");
    }

    return this.errors;
  }

  async validateServiceOrders(serviceOrders, clientId, proposalId){
    if (!Array.isArray(serviceOrders) || serviceOrders.length === 0) {
      this.errors.push('serviceOrders deve ser um array não vazio.');
    } else {
      if (new Set(serviceOrders).size !== serviceOrders.length) this.errors.push('serviceOrders não pode conter ordens repetidas.');
      for (const serviceOrderId of serviceOrders) {
        const serviceOrder = await this.serviceOrderRepository.findById(serviceOrderId);
        if (!serviceOrder) {
          this.errors.push(`Ordem de serviço com ID ${serviceOrderId} não encontrado.`);
        } else if (!proposalId || serviceOrder.proposal?.id !== proposalId) {
          this.validateLinkable(serviceOrder, serviceOrderId, clientId);
        }
      }
    }
  }

  validateLinkable(serviceOrder, serviceOrderId, clientId){
    if (serviceOrder.deletedAt || finishedStatuses.includes(currentStatus(serviceOrder.status))) {
      this.errors.push(`A ordem de serviço ${serviceOrderId} está finalizada ou excluída.`);
    }
    if (['ACCEPTED', 'REFUSED'].includes(serviceOrder.proposal?.status)) {
      this.errors.push(`A ordem de serviço ${serviceOrderId} pertence a um orçamento já decidido.`);
    }
    const ownerId = serviceOrder.vehicle?.clientId;
    if (clientId && ownerId && ownerId !== clientId) {
      this.errors.push(`A ordem de serviço ${serviceOrderId} pertence a outro cliente.`);
    }
  }
}
