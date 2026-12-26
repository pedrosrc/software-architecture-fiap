import logger from '../../../../../shared/observability/logger.js'
import { ServiceOrderService } from '../../application/services/service_order.service.js';
import { ClientService } from '../../../../identity/client/application/services/client.service.js';
import { VehicleService } from '../../../vehicle/application/services/vehicle.service.js';
import { ServiceOrderRepository } from '../../infra/prisma/service_order.repository.js';
import { ServiceRepository } from '../../../services/infra/prisma/service.repository.js';
import { MechanicRepository } from '../../../../identity/mechanic/infra/prisma/mechanic.repository.js';
import { VehicleRepository } from '../../../vehicle/infra/prisma/vehicle.repository.js';
import { ClientRepository } from '../../../../identity/client/infra/prisma/client.repository.js';
import { InventoryRepository } from '../../../../inventory/inventory/infra/prisma/inventory.repository.js';
import { UserRepository } from '../../../../identity/auth/infra/prisma/user.repository.js';
import { noticeError } from '../../../../../shared/observability/apm.js';
import { ownerScope } from '../../../../../shared/auth/ownership.js';
import { ProposalRepository } from '../../../../billing/proposal/infra/prisma/proposal.repository.js';
import { createServiceOrderWorkflow } from '../../service_order.module.js';
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

const serviceOrderRepository = new ServiceOrderRepository();
const serviceRepository = new ServiceRepository();
const mechanicRepository = new MechanicRepository();
const vehicleRepository = new VehicleRepository();
const clientRepository = new ClientRepository();
const userRepository = new UserRepository();
const inventoryRepository = new InventoryRepository();
const clientService = new ClientService(clientRepository, userRepository);
const vehicleService = new VehicleService(vehicleRepository, clientRepository);

const serviceOrderService = new ServiceOrderService(
  serviceOrderRepository,
  serviceRepository,
  mechanicRepository,
  vehicleRepository,
  clientRepository,
  inventoryRepository,
  clientService,
  vehicleService,
  createServiceOrderWorkflow(),
  new ProposalRepository()
);

export class ServiceOrderController {
  static async create(req, res) {
    try {
      const { errors, serviceOrder } = await serviceOrderService.create(req.body);
      if (errors) return res.status(400).json({ error: errors });
      return res.status(201).json(serviceOrder);
    } catch (error) {
      rethrowConflict(error)
      noticeError(error, {
        'serviceOrder.action': 'create',
      });
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async createFull(req, res) {
    try {
      const { errors, serviceOrder } = await serviceOrderService.createFull(req.body);
      if (errors) return res.status(400).json({ error: errors });
      return res.status(201).json(serviceOrder);
    } catch (error) {
      rethrowConflict(error)
      noticeError(error, {
        'serviceOrder.action': 'createFull',
      });
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async get(req, res) {
    try {
      const { errors, serviceOrder } = await serviceOrderService.get(req.params.id);
      if (errors) return res.status(404).json({ error: errors });
      return res.status(200).json(serviceOrder);
    } catch (error) {
      rethrowConflict(error)
      noticeError(error, {
        'serviceOrder.action': 'get',
      });
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async list(req, res) {
    try {
      const filters = {
        includeFinished: req.query.includeFinished === 'true',
        sortBy: req.query.sortBy === 'priority'? 'priority' : 'normal',
        sortOrder: req.query.sortOrder === 'asc' ? 'asc' : 'desc'
      };
      const { serviceOrders } = await serviceOrderService.list(filters);
      return res.status(200).json(serviceOrders);
    } catch (error) {
      rethrowConflict(error)
      noticeError(error, {
        'serviceOrder.action': 'list',
      });
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async update(req, res) {
    try {
      const { errors, serviceOrder } = await serviceOrderService.update(req.params.id, req.body);
      if (errors) return res.status(400).json({ error: errors });
      return res.status(200).json(serviceOrder);
    } catch (error) {
      rethrowConflict(error)
      noticeError(error, {
        'serviceOrder.action': 'update',
      });
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async restore(req, res) {
    try {
      const { errors, serviceOrder } = await serviceOrderService.restore(req.params.id);
      if (errors) return res.status(400).json({ error: errors });
      res.status(200).json(serviceOrder);
    } catch (error) {
      rethrowConflict(error)
      noticeError(error, {
        'serviceOrder.action': 'restore',
      });
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async delete(req, res) {
    try {
      const { errors } = await serviceOrderService.delete(req.params.id);
      if (errors) return res.status(400).json({ error: errors });
      return res.sendStatus(204);
    } catch (error) {
      rethrowConflict(error)
      noticeError(error, {
        'serviceOrder.action': 'delete',
      });
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async setMechanic(req, res) {
    try {
      const { errors, serviceOrder } = await serviceOrderService.setMechanic(
        req.params.id,
        req.body.mechanicId
      );
      if (errors) return res.status(400).json({ error: errors });
      return res.status(200).json(serviceOrder);
    } catch (error) {
      rethrowConflict(error)
      noticeError(error, {
        'serviceOrder.action': 'setMechanic',
      });
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async defineStatus(req, res) {
    try {
      const { errors, serviceOrder } = await serviceOrderService.defineStatus(
        req.params.id,
        req.body.status
      );
      if (errors) return res.status(400).json({ error: errors });
      return res.status(200).json(serviceOrder);
    } catch (error) {
      rethrowConflict(error)
      noticeError(error, {
        'serviceOrder.action': 'defineStatus',
      });
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async listByClient(req, res) {
    try {
      const { errors, serviceOrders } = await serviceOrderService.listByClient(req.params.clientId, ownerScope(req.user));
      if (errors) return res.status(404).json({ error: errors });
      return res.status(200).json(serviceOrders);
    } catch (error) {
      rethrowConflict(error)
      noticeError(error, {
        'serviceOrder.action': 'listByClient',
      });
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async averageExecution(req, res){
    try{
      const averageTime = await serviceOrderService.averageExecution()
      return res.status(200).json(averageTime);
    } catch(error){
      rethrowConflict(error)
      noticeError(error, {
        'serviceOrder.action': 'averageExecution',
      });
      logger.error(error);
      return res.status(500).json({ error: 'Internal server error'});
    }
  }
}