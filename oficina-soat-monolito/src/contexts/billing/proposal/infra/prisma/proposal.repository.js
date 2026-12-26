import prisma from "../../../../../shared/database/prisma.js";
import { ServiceOrderRepository } from "../../../../workshop/service_order/infra/prisma/service_order.repository.js";
import { ownedByClient } from '../../../../../shared/auth/ownership.js';
import { billableTotal, quoteOf } from '../../domain/billable-total.js';
import { Proposal } from "../../domain/entities/proposal.entity.js";
import { publishAfterCommit } from '../../../../../shared/events/event-bus.js';

export class ProposalRepository {
  async create(data) {
    const serviceOrderRepository = new ServiceOrderRepository();

    let totalAmount = 0;
    let clientId;
    const quotes = [];

    const { serviceOrders } = data;

    for (const serviceOrderId of serviceOrders) {
      const order = await serviceOrderRepository.findById(serviceOrderId);
      clientId = order.vehicle.clientId;
      const amount = quoteOf(order.services);
      quotes.push({ serviceOrderId, amount });
      totalAmount += amount;
    }

    const proposal = await prisma.proposal.create({
      data: {
        title: data.title,
        description: data.description,
        totalAmount,
        client: {
          connect: { id: clientId }
        },
        serviceOrders: {
          connect: serviceOrders.map(id => ({ id }))
        }
      },
      include: {
        client: {
          include: {
            user: true,
          },
        },
        serviceOrders: true
      },
    });

    for (const { serviceOrderId, amount } of quotes) {
      await this.setQuote(serviceOrderId, amount);
    }

    if(proposal.client.user.email){
      publishAfterCommit('Proposal:Created', {
        clientName: proposal.client.user.name,
        clientEmail: proposal.client.user.email,
        proposalTitle: proposal.title,
        occurredAt: proposal.createdAt,
      });
    }

    return new Proposal(proposal);
  }

  async createByCondition(condition){
    const proposal = await prisma.proposal.create({ data: condition })
    for (const { id } of condition.serviceOrders?.connect ?? []) {
      await this.quoteServiceOrder(id)
    }
    return new Proposal(proposal)
  }

  async quoteServiceOrder(serviceOrderId) {
    const links = await prisma.service_ServiceOrder.findMany({
      where: { serviceOrderId },
      include: { service: true },
    })
    await this.setQuote(serviceOrderId, quoteOf(links))
  }

  async setQuote(serviceOrderId, quotedAmount) {
    await prisma.service_Order.update({ where: { id: serviceOrderId }, data: { quotedAmount } })
  }

  async findProposalIdsOf(serviceOrderIds) {
    const orders = await prisma.service_Order.findMany({
      where: { id: { in: serviceOrderIds }, proposalId: { not: null } },
      select: { proposalId: true },
    })
    return [...new Set(orders.map((order) => order.proposalId))]
  }

  async findServiceOrderIds(proposalIds) {
    const orders = await prisma.service_Order.findMany({
      where: { proposalId: { in: proposalIds } },
      select: { id: true },
    })
    return orders.map((order) => order.id)
  }

  async lockWithServiceOrders(proposalIds, serviceOrderIds = []) {
    const proposals = [...new Set([...proposalIds, ...(await this.findProposalIdsOf(serviceOrderIds))])].sort()
    for (const proposalId of proposals) await this.lock(proposalId)

    const orders = [...new Set([...serviceOrderIds, ...(await this.findServiceOrderIds(proposalIds))])].sort()
    for (const id of orders) {
      await prisma.service_Order.updateMany({ where: { id }, data: { updatedAt: new Date() } })
    }
  }

  async recalculateTotal(proposalId) {
    await this.lock(proposalId)
    const proposal = await prisma.proposal.findUnique({
      where: { id: proposalId },
      include: { serviceOrders: { include: { status: { orderBy: { createdAt: 'asc' } } } } },
    })
    if (!proposal || proposal.status === 'REFUSED') return

    await prisma.proposal.update({
      where: { id: proposalId },
      data: { totalAmount: billableTotal(proposal.serviceOrders) },
    })
  }

  async findById(id){
    const proposal = await prisma.proposal.findUnique({
      where: { id },
      include: {
        client: true,
        serviceOrders: true
      }
    })
    return proposal ? new Proposal(proposal) : null;
  }

  async findOwned(id, scope) {
    const proposal = await prisma.proposal.findFirst({
      where: { id, ...ownedByClient(scope) },
      include: { client: true, serviceOrders: true },
    })
    return proposal ? new Proposal(proposal) : null;
  }

  async findAll() {
    const proposals = await prisma.proposal.findMany({
      include: {
        client: true,
        serviceOrders: true
      }
    })
    return proposals.map(proposal => new Proposal(proposal)) || [];
  }

  async update(id, data) {
    if (data.serviceOrders) {
      const currentProposal = await prisma.proposal.findUnique({
        where: { id },
        include: { serviceOrders: true },
      });

      const currentServiceOrdersIds = currentProposal.serviceOrders.map(so => so.id);
      const newServiceOrdersIds = data.serviceOrders;

      const serviceOrdersToAdd = newServiceOrdersIds.filter(id => !currentServiceOrdersIds.includes(id));
      const serviceOrdersToRemove = currentServiceOrdersIds.filter(id => !newServiceOrdersIds.includes(id));

      if (serviceOrdersToAdd.length > 0) {
        await prisma.proposal.update({
          where: { id },
          data: {
            serviceOrders: {
              connect: serviceOrdersToAdd.map(serviceOrderId => ({ id: serviceOrderId })),
            },
          },
        });
      }

      if (serviceOrdersToRemove.length > 0) {
        await prisma.proposal.update({
          where: { id },
          data: {
            serviceOrders: {
              disconnect: serviceOrdersToRemove.map(serviceOrderId => ({ id: serviceOrderId })),
            },
          },
        });
      }


      delete data.serviceOrders;
    }

    const proposal = await prisma.proposal.update({
      where: { id },
      data,
      include: { serviceOrders: true, client: true },
    });

    return new Proposal(proposal);
  }

  async lock(id) {
    await prisma.proposal.updateMany({ where: { id }, data: { updatedAt: new Date() } })
  }

  async decide(id, status) {
    const { count } = await prisma.proposal.updateMany({
      where: { id, status: 'PENDING' },
      data: { status },
    })
    return count === 1
  }

  async findForBilling(id) {
    return prisma.proposal.findUnique({
      where: { id },
      include: {
        client: { include: { user: true } },
        serviceOrders: { include: { status: { orderBy: { createdAt: 'asc' } } } },
        payment: true,
      },
    })
  }
}
