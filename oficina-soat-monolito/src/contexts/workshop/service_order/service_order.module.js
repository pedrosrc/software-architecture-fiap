import { ServiceOrderWorkflow } from './application/services/service_order_workflow.service.js'
import { ServiceOrderRepository } from './infra/prisma/service_order.repository.js'
import { ClientRepository } from '../../identity/client/infra/prisma/client.repository.js'
import { InventoryRepository } from '../../inventory/inventory/infra/prisma/inventory.repository.js'
import { StockTransactionRepository } from '../../inventory/stock_transaction/infra/prisma/stock-transaction.repository.js'
import { StockReservationService } from '../../inventory/stock_transaction/application/services/stock-reservation.service.js'
import { ProposalIssuer } from '../../billing/proposal/application/services/proposal-issuer.service.js'
import { ProposalRepository } from '../../billing/proposal/infra/prisma/proposal.repository.js'

export function createServiceOrderWorkflow() {
  return new ServiceOrderWorkflow({
    serviceOrderRepository: new ServiceOrderRepository(),
    clientRepository: new ClientRepository(),
    stockReservation: new StockReservationService(new StockTransactionRepository(), new InventoryRepository()),
    proposalIssuer: new ProposalIssuer(new ProposalRepository()),
    proposalRepository: new ProposalRepository(),
  })
}
