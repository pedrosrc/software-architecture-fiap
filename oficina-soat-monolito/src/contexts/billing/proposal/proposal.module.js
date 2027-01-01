import { ClientBudgetService } from './application/services/client-budget.service.js'
import { ProposalService } from './application/services/proposal.service.js'
import { ClientBudgetRepository } from './infra/prisma/client-budget.repository.js'
import { ProposalRepository } from './infra/prisma/proposal.repository.js'
import { ClientRepository } from '../../identity/client/infra/prisma/client.repository.js'
import { ServiceOrderRepository } from '../../workshop/service_order/infra/prisma/service_order.repository.js'
import { createServiceOrderWorkflow } from '../../workshop/service_order/service_order.module.js'

export function createClientBudgetService() {
  const proposalRepository = new ProposalRepository()
  return new ClientBudgetService({
    clientBudgetRepository: new ClientBudgetRepository(),
    proposalRepository,
    proposalService: new ProposalService(
      proposalRepository,
      new ClientRepository(),
      new ServiceOrderRepository(),
      createServiceOrderWorkflow()
    ),
  })
}
