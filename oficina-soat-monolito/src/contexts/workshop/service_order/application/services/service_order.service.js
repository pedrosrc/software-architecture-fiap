import { ServiceOrderValidator } from "../validators/service_order.validator.js";
import { finishedStatuses } from "../../domain/constants/service_order.constants.js";
import { recordCustomEvent } from '../../../../../shared/observability/apm.js';
import { runInTransaction } from '../../../../../shared/database/transaction.js';
import { BusinessError } from '../../../../../shared/errors/business-error.js';
import { pick } from '../../../../../shared/domain/pick.js';
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

export class ServiceOrderService {
  constructor(serviceOrderRepo, serviceRepo, mechanicRepo, vehicleRepo, clientRepo, inventoryRepo, clientService, vehicleService, workflow, proposalRepository) {
    this.proposalRepository = proposalRepository;
    this.serviceOrderRepository = serviceOrderRepo;
    this.serviceRepository = serviceRepo;
    this.mechanicRepository = mechanicRepo;
    this.vehicleRepository = vehicleRepo;
    this.clientRepository = clientRepo;
    this.inventoryRepository = inventoryRepo;
    this.clientService = clientService;
    this.vehicleService = vehicleService;
    this.workflow = workflow;
  }

  async create(data) {
    const validator = new ServiceOrderValidator(
      data,
      this.serviceOrderRepository,
      this.serviceRepository,
      this.mechanicRepository,
      this.vehicleRepository
    );
    const errors = await validator.validateCreate();

    if (errors.length > 0) {
      recordCustomEvent('ServiceOrderFailed', {
        acao: 'create_rejected',
        errors: errors.join(', '),
      });
      return { errors };
    }

    const serviceOrder = await runInTransaction(() =>
      this.serviceOrderRepository.create(
        pick(data, ['description', 'vehicleId', 'mechanicId', 'services', 'createProposal'])
      )
    );
    recordCustomEvent('ServiceOrderSuccess', {
      acao: 'created'
    });
    return { serviceOrder };
  }

  async createFull(data) {
    if (!data.client || !data.vehicle || !data.serviceIds || !Array.isArray(data.serviceIds) || data.serviceIds.length === 0) {
      return { errors: ["Dados incompletos para criação de ordem de serviço"] };
    }

    try {
      const serviceOrder = await runInTransaction(() => this.createClientVehicleAndOrder(data));
      recordCustomEvent('ServiceOrderSuccess', {
        acao: 'created'
      });
      return { serviceOrder };
    } catch (error) {
      rethrowConflict(error)
      if (!(error instanceof BusinessError)) throw error;
      recordCustomEvent('ServiceOrderFailed', {
        acao: 'create_rejected',
        errors: error.message,
      });
      return { errors: error.errors };
    }
  }

  async createClientVehicleAndOrder(data) {
    const clientResult = await this.clientService.create(data.client);
    if (clientResult.errors) throw new BusinessError(clientResult.errors);

    const vehicleResult = await this.vehicleService.create({ ...data.vehicle, clientId: clientResult.client.id });
    if (vehicleResult.errors) throw new BusinessError(vehicleResult.errors);

    const services = [];
    for (const serviceId of data.serviceIds) {
      const service = await this.serviceRepository.findById(serviceId);
      if (!service) throw new BusinessError(`Serviço com ID ${serviceId} não encontrado.`);
      services.push(service);
    }

    const serviceOrderData = {
      vehicleId: vehicleResult.vehicle.id,
      services: services.map(service => service.id),
      description: data.description,
      ...(data.mechanicId && { mechanicId: data.mechanicId }),
    };

    const validator = new ServiceOrderValidator(
      serviceOrderData,
      this.serviceOrderRepository,
      this.serviceRepository,
      this.mechanicRepository,
      this.vehicleRepository,
      this.clientRepository
    );
    const errors = await validator.validateCreate();
    if (errors.length > 0) throw new BusinessError(errors);

    return this.serviceOrderRepository.create(serviceOrderData);
  }

  async get(id) {
    const serviceOrder = await this.serviceOrderRepository.findById(id);
    if (!serviceOrder) {
      recordCustomEvent('ServiceOrderFailed', {
        acao: 'get_rejected',
        errors: "Ordem de serviço não encontrada",
      });
      return { errors: ["Ordem de serviço não encontrada"] };
    }
    return { serviceOrder };
  }

  async list({ includeFinished, sortBy, sortOrder }) {
    const repoOptions = {
      orderBy: {
        createdAt: sortOrder
      },
      where: { deletedAt: null }
    };

    if (!includeFinished) {
      repoOptions.where = {
        deletedAt: null,
        status: {
          none: {
            status: { in: finishedStatuses }
          }
        }
      };
    }
    let serviceOrders = await this.serviceOrderRepository.findAll(repoOptions);
    if (sortBy === 'priority') {
      const statusPriority = {
        IN_PROGRESS: 1,
        WAITING_APPROVAL: 2,
        IN_DIAGNOSIS: 3,
        RECEIVED: 4
      };

      serviceOrders = serviceOrders.sort((a, b) => {
        const statusAStr = a.status?.at(-1)?.status || '';
        const statusBStr = b.status?.at(-1)?.status || '';

        const priorityA = statusPriority[statusAStr] || 99;
        const priorityB = statusPriority[statusBStr] || 99;

        return priorityA - priorityB;
      });
    }
    return { serviceOrders };
  }

  async update(id, data) {
    return runInTransaction(async () => {
      await this.serviceOrderRepository.lock(id);
      const validator = new ServiceOrderValidator(
        data,
        this.serviceOrderRepository,
        this.serviceRepository,
        this.mechanicRepository,
        this.vehicleRepository
      );
      const errors = await validator.validateUpdate(id);

      if (errors.length > 0) {
        recordCustomEvent('ServiceOrderFailed', {
          acao: 'update_rejected',
          errors: errors.join(', '),
        });
        return { errors };
      }

      const serviceOrder = await this.serviceOrderRepository.update(
        id,
        pick(data, ['description', 'vehicleId', 'services'])
      );
      if (data.services && serviceOrder.proposal?.id) {
        await this.proposalRepository.quoteServiceOrder(id);
        await this.proposalRepository.recalculateTotal(serviceOrder.proposal.id);
      }
      return { serviceOrder };
    });
  }

  async recalculateProposalOf(id) {
    const serviceOrder = await this.serviceOrderRepository.findById(id);
    if (serviceOrder?.proposal?.id) {
      await this.proposalRepository.recalculateTotal(serviceOrder.proposal.id);
    }
  }

  async restore(id) {
    return runInTransaction(async () => {
      await this.serviceOrderRepository.lock(id);
      return this.restoreLocked(id);
    });
  }

  async restoreLocked(id) {
    const validator = new ServiceOrderValidator(
      {},
      this.serviceOrderRepository,
      this.serviceRepository
    );
    const errors = await validator.validateRestore(id);

    if (errors.length > 0) {
      recordCustomEvent('ServiceOrderFailed', {
        acao: 'restore_rejected',
        errors: errors.join(', '),
      });
      return { errors };
    }

    const serviceOrder = await this.serviceOrderRepository.restore(id);
    if (!serviceOrder) {
      return { errors: ["Ordem de serviço não encontrada"] };
    }
    await this.recalculateProposalOf(id);
    return { serviceOrder };
  }

  async delete(id) {
    return runInTransaction(async () => {
      await this.serviceOrderRepository.lock(id);
      const validator = new ServiceOrderValidator(
        {},
        this.serviceOrderRepository,
        this.serviceRepository
      );
      const errors = await validator.validateDelete(id);

      if (errors.length > 0) {
        recordCustomEvent('ServiceOrderFailed', {
          acao: 'delete_rejected',
          errors: errors.join(', '),
        });
        return { errors };
      }

      await this.serviceOrderRepository.delete(id);
      await this.recalculateProposalOf(id);
      return {};
    });
  }

  async setMechanic(id, mechanicId) {
    const validator = new ServiceOrderValidator(
      { mechanicId },
      this.serviceOrderRepository,
      this.serviceRepository,
      this.mechanicRepository
    );
    const errors = await validator.validateSetMechanic(id);

    if (errors.length > 0) {
      recordCustomEvent('ServiceOrderFailed', {
        acao: 'setMechanic_rejected',
        errors: errors.join(', '),
      });
      return { errors };
    }

    const serviceOrder = await this.serviceOrderRepository.setMechanic(id, mechanicId);
    if (!serviceOrder) {
      return { errors: ["Ordem de serviço não encontrada"] };
    }
    return { serviceOrder };
  }

  async defineStatus(id, status) {
    try {
      const serviceOrder = await runInTransaction(() => this.validateAndTransition(id, status));
      return { serviceOrder };
    } catch (error) {
      rethrowConflict(error)
      if (!(error instanceof BusinessError)) throw error;
      recordCustomEvent('ServiceOrderFailed', {
        acao: 'defineStatus_rejected',
        errors: error.message,
      });
      return { errors: error.errors };
    }
  }

  async validateAndTransition(id, status) {
    await this.serviceOrderRepository.lock(id);
    const validator = new ServiceOrderValidator(
      { status },
      this.serviceOrderRepository,
      this.serviceRepository,
      {},
      {},
      {},
      this.inventoryRepository
    );
    const errors = await validator.validateDefineStatus(id, status);
    if (errors.length > 0) throw new BusinessError(errors);

    const current = await this.serviceOrderRepository.findById(id);
    const serviceOrder = current && await this.workflow.transition(current, status);
    if (!serviceOrder) throw new BusinessError('Ordem de serviço não encontrada');
    return serviceOrder;
  }

  async listByClient(clientId, scope = null) {
    const validator = new ServiceOrderValidator(
      {},
      this.serviceOrderRepository,
      this.serviceRepository,
      null,
      null,
      this.clientRepository
    );
    const errors = scope && !(await this.clientRepository.findOwned(clientId, scope))
      ? ['Cliente não encontrado.']
      : await validator.validateListByClient(clientId);
    if (errors.length > 0) {
      recordCustomEvent('ServiceOrderFailed', {
        acao: 'listByClient_rejected',
        errors: errors.join(', '),
      });
      return { errors };
    }
    const serviceOrders = scope
      ? await this.serviceOrderRepository.findByClientId(clientId, scope)
      : await this.serviceOrderRepository.findByClientId(clientId);
    if (!serviceOrders) {
      return { errors: ["Nenhuma ordem de serviço encontrada para este cliente"] };
    }
    return { serviceOrders };
  }

  async averageExecution() {
    const serviceOrders = await this.serviceOrderRepository.past30days();

    const finishedDurations = serviceOrders
      .map(order => {
        const finishedStatus = order.status
          ?.filter(s => s.status === 'FINISHED')
          ?.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
        if (!finishedStatus) return null;

        const createdAt = new Date(order.createdAt);
        const finishedAt = new Date(finishedStatus.createdAt);
        const durationMs = finishedAt - createdAt;
        return durationMs / (1000 * 60 * 60);
      })
      .filter(Boolean);
    if (finishedDurations.length === 0) return 0;

    const averageTime = finishedDurations.reduce((acc, cur) => acc + cur, 0) / finishedDurations.length;

    return `${averageTime.toFixed(2)} hora(s) em média nos últimos 30 dias.`;
  }
}