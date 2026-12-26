import { ProposalValidator } from '../validators/proposal.validator.js'
import { runInTransaction } from '../../../../../shared/database/transaction.js'
import { BusinessError } from '../../../../../shared/errors/business-error.js'
import { currentStatus } from '../../../../workshop/service_order/domain/current_status.js'
import { finishedStatuses } from '../../../../workshop/service_order/domain/constants/service_order.constants.js'
import { isBillable } from '../../domain/billable-total.js'
import { pick } from '../../../../../shared/domain/pick.js'
import logger from '../../../../../shared/observability/logger.js'
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

const idsIn = (value) => (Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);

export class ProposalService {
  constructor(proposalRepository, clientRepository, serviceOrderRepository, serviceOrderWorkflow){
    this.proposalRepository = proposalRepository;
    this.clientRepository = clientRepository;
    this.serviceOrderRepository = serviceOrderRepository;
    this.serviceOrderWorkflow = serviceOrderWorkflow;
  }

  async create(data){
    try {
      return await runInTransaction(async () => {
        const serviceOrderIds = idsIn(data?.serviceOrders);
        await this.proposalRepository.lockWithServiceOrders([], serviceOrderIds);

        const validator = new ProposalValidator(
          data, this.proposalRepository, this.clientRepository,
          this.serviceOrderRepository
        );
        const errors = await validator.validateCreate();
        if(errors.length > 0) {
          return { errors };
        }

        const previous = await this.proposalRepository.findProposalIdsOf(serviceOrderIds);
        const proposal = await this.proposalRepository.create(pick(data, ['title', 'description', 'serviceOrders']));
        await this.recalculate(previous);
        return { proposal };
      });
    } catch (error) {
      rethrowConflict(error)
      logger.error({ err: error }, 'Falha no serviço de orçamentos')
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async recalculate(proposalIds) {
    for (const proposalId of [...proposalIds].sort()) {
      await this.proposalRepository.recalculateTotal(proposalId);
    }
  }

  async get(id, scope = null) {
    try {
      if (scope) {
        const owned = await this.proposalRepository.findOwned(id, scope);
        return owned ? { proposal: owned } : { errors: ['Orçamento não encontrado'] };
      }

      const validator = new ProposalValidator(
        {}, this.proposalRepository
      );
  
      const errors = await validator.validateGet(id);
      if(errors.length > 0){
        return { errors };
      }
      
      const proposal = await this.proposalRepository.findById(id)
      return { proposal };
    } catch (error) {
      rethrowConflict(error)
      logger.error({ err: error }, 'Falha no serviço de orçamentos')
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async list() {
    try {
      const proposals = await this.proposalRepository.findAll();
      return { proposals };
    } catch (error) {
      rethrowConflict(error)
      logger.error({ err: error }, 'Falha no serviço de orçamentos')
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async update(id, data){
    try {
      return await runInTransaction(() => this.applyUpdate(id, data));
    } catch (error) {
      rethrowConflict(error)
      logger.error({ err: error }, 'Falha no serviço de orçamentos')
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async applyUpdate(id, data) {
    const requested = idsIn(data?.serviceOrders);
    await this.proposalRepository.lockWithServiceOrders([id], requested);

    const validator = new ProposalValidator(
      data, this.proposalRepository, this.clientRepository,
      this.serviceOrderRepository
    )
    const errors = await validator.validateUpdate(id);

    if (errors.length > 0) {
      return { errors };
    }

    const changes = pick(data, ['title', 'description', 'serviceOrders']);
    if (!changes.serviceOrders) {
      return { proposal: await this.proposalRepository.update(id, changes) };
    }

    const linked = await this.proposalRepository.findServiceOrderIds([id]);
    const previous = await this.proposalRepository.findProposalIdsOf(requested);
    await this.proposalRepository.update(id, changes);
    for (const serviceOrderId of requested.filter((orderId) => !linked.includes(orderId))) {
      await this.proposalRepository.quoteServiceOrder(serviceOrderId);
    }
    for (const serviceOrderId of linked.filter((orderId) => !requested.includes(orderId))) {
      await this.proposalRepository.setQuote(serviceOrderId, null);
    }
    await this.recalculate(new Set([id, ...previous]));
    return { proposal: await this.proposalRepository.findById(id) };
  }

  async updateStatus(id, data){
    try{
      const validator = new ProposalValidator(
        data, this.proposalRepository
      )
      const errors = await validator.validateUpdateStatus(id);

      if(errors.length > 0 ) {
        return { errors };
      }
      const { status, observation } = data;
      const proposal = await runInTransaction(() => this.decide(id, status, observation));
      return { proposal }
    } catch (error) {
      rethrowConflict(error)
      if (error instanceof BusinessError) return { errors: error.errors };
      logger.error({ err: error }, 'Falha no serviço de orçamentos')
      return { errors: [{ error: "Internal server error" }] };
    }
  }

  async ensureStillOpen(id, decision) {
    const { serviceOrders } = await this.proposalRepository.findForBilling(id);
    const billable = serviceOrders.filter(isBillable);
    if (serviceOrders.length > 0 && billable.length === 0) {
      throw new BusinessError('Todas as ordens de serviço deste orçamento foram canceladas ou excluídas.');
    }
    if (decision === 'REFUSED' && billable.some((order) => finishedStatuses.includes(currentStatus(order.status)))) {
      throw new BusinessError('Há ordem de serviço finalizada neste orçamento; ele não pode mais ser recusado.');
    }
  }

  async decide(id, status, observation){
    const decided = await this.proposalRepository.decide(id, status);
    if (!decided) throw new BusinessError('Este orçamento já foi decidido.');
    await this.ensureStillOpen(id, status);

    await this.serviceOrderWorkflow.applyProposalDecision(id, status, observation);
    return this.proposalRepository.findById(id);
  }
}
