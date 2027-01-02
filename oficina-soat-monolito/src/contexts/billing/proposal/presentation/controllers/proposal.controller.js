import logger from '../../../../../shared/observability/logger.js'
import { createServiceOrderWorkflow } from '../../../../workshop/service_order/service_order.module.js'
import { ownerScope } from '../../../../../shared/auth/ownership.js'
import { ProposalService } from '../../application/services/proposal.service.js'
import { createClientBudgetService } from '../../proposal.module.js'
import { BusinessError } from '../../../../../shared/errors/business-error.js'
import { ProposalRepository } from '../../infra/prisma/proposal.repository.js'
import { ClientRepository } from '../../../../identity/client/infra/prisma/client.repository.js';
import { ServiceOrderRepository } from '../../../../workshop/service_order/infra/prisma/service_order.repository.js';
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

const proposalRepository = new ProposalRepository();
const clientRepository = new ClientRepository();
const serviceOrderRepository = new ServiceOrderRepository();
const proposalService = new ProposalService(proposalRepository, clientRepository, serviceOrderRepository, createServiceOrderWorkflow());
const clientBudgetService = createClientBudgetService();

export class ProposalController {
  static async create(req, res) {
    try{
      const { errors , proposal } = await proposalService.create(req.body);
      if(errors) return res.status(400).json({ error: errors });
      return res.status(201).json(proposal)
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async get(req, res) {
    try{
      const { errors, proposal } = await proposalService.get(req.params.id, ownerScope(req.user));
      if(errors) return res.status(404).json({ error: errors });
      return res.status(200).json(proposal);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' })
    }
  }

  static async list(req, res) {
    try{
      const { proposals } = await proposalService.list();
      return res.status(200).json(proposals);
    }catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error'});
    }
  }
  
  static async update(req, res) {
    try {
      const { errors, proposal } = await proposalService.update(req.params.id, req.body);
      if (errors) return res.status(400).json({ error: errors });
      return res.status(200).json(proposal);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async decide(req, res) {
    try {
      await clientBudgetService.decideAsShown(req.params.id, req.body, ownerScope(req.user));
      return res.status(204).end();
    } catch (error) {
      if (error instanceof BusinessError && error.status) return res.status(error.status).json({ error: error.errors });
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async updateStatus(req, res){
    try {
      const { errors , proposal } = await proposalService.updateStatus(req.params.id, req.body );
      if(errors) return res.status(400).json({ error: errors });
      return res.status(200).json(proposal);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: 'Internal server error'});
    }
  }
}