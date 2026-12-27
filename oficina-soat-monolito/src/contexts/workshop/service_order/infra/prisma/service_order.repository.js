import prisma from "../../../../../shared/database/prisma.js";
import { recordCustomEvent } from "../../../../../shared/observability/apm.js";
import { ownedByClient } from '../../../../../shared/auth/ownership.js';
import { ServiceOrder } from "../../domain/entities/service_order.entity.js";
import { ProposalRepository } from '../../../../billing/proposal/infra/prisma/proposal.repository.js'

const STATUS_HISTORY = { orderBy: { createdAt: 'asc' } };
const MECHANIC_NAME = { include: { user: { select: { id: true, name: true } } } };
export class ServiceOrderRepository {
  constructor(proposalRepo = null) {
    this.proposalRepository = proposalRepo || new ProposalRepository();
  }
  async create(data) {
    const { services, createProposal } = data;
    if (services) delete data.services;
    delete data.createProposal;

    const serviceOrder = await prisma.service_Order.create({ data, include: {vehicle: true} });
    const status = await prisma.service_Order_Status_History.create({
      data: {
        serviceOrderId: serviceOrder.id,
        status: "RECEIVED"
      }
    })

    if (services) {
      const createdServices = await Promise.all(
        services.map(serviceId =>
          prisma.service_ServiceOrder.create({
            data: {
              serviceOrderId: serviceOrder.id,
              serviceId,
            },
            include: { service: true },
          })
        )
      );
      if(createProposal){
        const servicesData = await prisma.service.findMany({
          where: { id: { in: services } },
          select: { price: true },
        });
        const totalAmount = servicesData.reduce((acc, s) => acc + s.price, 0);
        const proposalData = {
          title: `Serviço para ${serviceOrder.vehicleId}`,
          description: '',
          totalAmount: Math.max(totalAmount, 0),
          serviceOrders: {
            connect: [{ id: serviceOrder.id }]
          },
          client: {
            connect: { id: serviceOrder.vehicle.clientId }
          }
        }
        const proposal = await this.proposalRepository.createByCondition(proposalData)
        serviceOrder.proposal = proposal
      }

      return new ServiceOrder({ ...serviceOrder, services: createdServices, status });
    }
    return new ServiceOrder(serviceOrder, status);
  }

  async findById(id) {
    const serviceOrder = await prisma.service_Order.findUnique({
      where: { id },
      include: { services: { include: { service: { include: { serviceResources: true } } } }, vehicle: true, mechanic: MECHANIC_NAME, proposal: true, status: STATUS_HISTORY },
    });
    return serviceOrder ? new ServiceOrder(serviceOrder) : null;
  }

  async findAll(options = {}) {
    const { where, orderBy } = options;
    const serviceOrders = await prisma.service_Order.findMany({
      where: where || {},
      orderBy: orderBy || { createdAt: 'asc' },
      include: { 
        services: { include: { service: true } }, 
        vehicle: true, 
        proposal: true, 
        status: STATUS_HISTORY 
      },
    });
    return serviceOrders.map(so => new ServiceOrder(so)) || [];
  }

  async update(id, data) {
    if (data.services) {
      const currentServices = await prisma.service_ServiceOrder.findMany({ where: { serviceOrderId: id } });
      const currentServiceIds = currentServices.map(s => s.serviceId);
      const newServiceIds = data.services;

      const servicesToAdd = newServiceIds.filter(serviceId => !currentServiceIds.includes(serviceId));
      const servicesToRemove = currentServiceIds.filter(serviceId => !newServiceIds.includes(serviceId));

      await Promise.all(
        servicesToAdd.map(serviceId =>
          prisma.service_ServiceOrder.create({
            data: {
              serviceOrderId: id,
              serviceId,
            },
          })
        ) );

      await Promise.all(
        servicesToRemove.map(serviceId =>
          prisma.service_ServiceOrder.deleteMany({
            where: {
              serviceOrderId: id,
              serviceId,
            },
          })
        )
      );

      delete data.services;
    }
    const serviceOrder = await prisma.service_Order.update({
      where: { id },
      data,
      include: { services: { include: { service: true } }, vehicle: true, proposal: true, status: STATUS_HISTORY },
    });
    return new ServiceOrder(serviceOrder);
  }

  async restore(id) {
    const serviceOrder = await prisma.service_Order.update({
      where: { id },
      data: { deletedAt: null },
      include: { services: { include: { service: true } }, proposal: true, status: STATUS_HISTORY },
    });
    return new ServiceOrder(serviceOrder);
  }

  async delete(id) {
    await prisma.service_Order.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async setMechanic(id, mechanicId) {
    const serviceOrder = await prisma.service_Order.update({
      where: { id },
      data: { mechanicId },
      include: { services: { include: { service: true } }, mechanic: { include: { user: true } }, proposal: true, status: STATUS_HISTORY },
    });
    return new ServiceOrder(serviceOrder);
  }

  async lock(id) {
    const order = await prisma.service_Order.findUnique({ where: { id }, select: { proposalId: true } });
    if (order?.proposalId) {
      await prisma.proposal.updateMany({ where: { id: order.proposalId }, data: { updatedAt: new Date() } });
    }
    await prisma.service_Order.updateMany({ where: { id }, data: { updatedAt: new Date() } });
  }

  async findIdsByProposal(proposalId) {
    const serviceOrders = await prisma.service_Order.findMany({
      where: { proposalId },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    return serviceOrders.map(serviceOrder => serviceOrder.id);
  }

  async markStockReserved(id, stockReservationId) {
    await prisma.service_Order.update({
      where: { id },
      data: { stockReservedAt: new Date(), stockReservationId },
    });
  }

  async clearStockReservation(id) {
    await prisma.service_Order.update({ where: { id }, data: { stockReservedAt: null } });
  }

  async defineStatus(id, status, observation) {
    const lastStatusEntry = await prisma.service_Order_Status_History.findFirst({
      where: { serviceOrderId: id },
      orderBy: { createdAt: 'desc' },
    });

    const statusHistory = await prisma.service_Order_Status_History.create({
      data: {
        status,
        serviceOrderId: id,
        ...(observation && { observation })
      },
      include: { serviceOrder: {include: { services: { include: { service: { include: { serviceResources: true } } } }, vehicle: true, proposal: true, status: STATUS_HISTORY }}}
    })

    if (lastStatusEntry) {
      const startTime = new Date(lastStatusEntry.createdAt).getTime();
      const endTime = new Date(statusHistory.createdAt).getTime();
      const durationInSeconds = (endTime - startTime) / 1000;

      recordCustomEvent('ServiceOrderStatusChange', {
        serviceOrderId: id,
        fromStatus: lastStatusEntry.status,
        toStatus: status,
        durationInSeconds: durationInSeconds,
        durationInMinutes: durationInSeconds / 60 
      });
    } else {
      recordCustomEvent('ServiceOrderStatusChange', {
        serviceOrderId: id,
        fromStatus: 'NONE',
        toStatus: status,
        durationInSeconds: 0,
        durationInMinutes: 0
      });
    }

    return new ServiceOrder(statusHistory.serviceOrder);
  }

  async findByClientId(clientId, scope = null) {
    const serviceOrders = await prisma.service_Order.findMany({
      where: {
        vehicle: {
          clientId: clientId,
          ...ownedByClient(scope),
        },
        deletedAt: null
      },
      include: { services: { include: { service: true } }, vehicle: true, proposal: true, status: STATUS_HISTORY },
    });
    return serviceOrders.map(so => new ServiceOrder(so)) || [];
  }

  async past30days(){
    const now = new Date();
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(now.getDate() - 30);

    const serviceOrders = await prisma.service_Order.findMany({
      where: {
        createdAt: {
          gte: thirtyDaysAgo,
          lte: now,
        },
        status: {
          some: {
            status: "FINISHED"
          }
        }
      },
      include: {
        status: STATUS_HISTORY
      }
    })

    return serviceOrders.map(so => new ServiceOrder(so)) || [];
  }
}