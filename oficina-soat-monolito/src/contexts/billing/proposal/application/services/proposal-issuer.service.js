export class ProposalIssuer {
  constructor(proposalRepository) {
    this.proposalRepository = proposalRepository
  }

  async ensureForServiceOrder(serviceOrder) {
    if (serviceOrder.proposal) return serviceOrder.proposal

    return this.proposalRepository.create({
      title: `Orçamento da OS ${serviceOrder.id}`,
      description: serviceOrder.description,
      serviceOrders: [serviceOrder.id],
    })
  }
}
