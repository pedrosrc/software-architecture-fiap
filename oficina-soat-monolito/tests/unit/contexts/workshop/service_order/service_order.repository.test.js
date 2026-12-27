import { ServiceOrderRepository } from '../../../../../src/contexts/workshop/service_order/infra/prisma/service_order.repository.js';
import { ServiceOrder } from '../../../../../src/contexts/workshop/service_order/domain/entities/service_order.entity.js';
import { ProposalRepository } from '../../../../../src/contexts/billing/proposal/infra/prisma/proposal.repository.js';
import prisma from "../../../../../src/shared/database/prisma.js";

jest.mock('../../../../../src/shared/database/prisma.js', () => ({
  __esModule: true,
  default: {
    service_Order: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    service_ServiceOrder: {
      create: jest.fn(),
      findMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    service_Order_Status_History: {
      create: jest.fn(),
      findFirst: jest.fn()
    },
    service: {
      findMany: jest.fn(),
    },
    stockTransaction: {
      create: jest.fn(),
    },
    inventory: {
      update: jest.fn(),
    },
  },
}));

jest.mock('../../../../../src/contexts/billing/proposal/infra/prisma/proposal.repository.js');

const proposalRepositoryMock = {
  createByCondition: jest.fn(),
};

describe('ServiceOrderRepository', () => {
  let serviceOrderRepository;
  let prismaMock;

  beforeEach(() => {
    jest.clearAllMocks();
    ProposalRepository.mockImplementation(() => proposalRepositoryMock);
    serviceOrderRepository = new ServiceOrderRepository();
    prismaMock = prisma;
  });

  describe('create', () => {
    it('deve criar uma ordem de serviço sem serviços e proposta', async () => {
      const mockData = { description: 'Test order', vehicleId: 1 };
      const mockServiceOrder = { id: 1, ...mockData, vehicle: { id: 1, clientId: 1 } };
      const mockStatusHistory = { id: 1, serviceOrderId: 1, status: 'RECEIVED' };

      prismaMock.service_Order.create.mockResolvedValue(mockServiceOrder);
      prismaMock.service_Order_Status_History.create.mockResolvedValue(mockStatusHistory);

      const result = await serviceOrderRepository.create(mockData);

      expect(prismaMock.service_Order.create).toHaveBeenCalledWith({
        data: mockData,
        include: { vehicle: true },
      });
      expect(prismaMock.service_Order_Status_History.create).toHaveBeenCalledWith({
        data: {
          serviceOrderId: 1,
          status: "RECEIVED"
        }
      });
      expect(result).toBeInstanceOf(ServiceOrder);
    });

    it('deve criar uma ordem de serviço com serviços e proposta', async () => {
      const mockData = {
        description: 'Test order',
        vehicleId: 1,
        services: [1, 2],
        createProposal: true,
      };
      const mockServiceOrder = {
        id: 1,
        description: 'Test order',
        vehicleId: 1,
        vehicle: { clientId: 1 },
      };
      const mockStatusHistory = { id: 1, serviceOrderId: 1, status: 'RECEIVED' };
      const mockServices = [
        { serviceOrderId: 1, serviceId: 1, service: { price: 100 } },
        { serviceOrderId: 1, serviceId: 2, service: { price: 200 } },
      ];
      const mockProposal = { id: 1, title: 'Test proposal' };

      prismaMock.service_Order.create.mockResolvedValue(mockServiceOrder);
      prismaMock.service_Order_Status_History.create.mockResolvedValue(mockStatusHistory);
      prismaMock.service_ServiceOrder.create
        .mockResolvedValueOnce(mockServices[0])
        .mockResolvedValueOnce(mockServices[1]);
      prismaMock.service.findMany.mockResolvedValue([
        { price: 100 },
        { price: 200 },
      ]);
      proposalRepositoryMock.createByCondition.mockResolvedValue(mockProposal);

      const result = await serviceOrderRepository.create(mockData);

      expect(prismaMock.service_Order.create).toHaveBeenCalledWith({
        data: { description: 'Test order', vehicleId: 1 },
        include: { vehicle: true },
      });
      expect(prismaMock.service_Order_Status_History.create).toHaveBeenCalledWith({
        data: {
          serviceOrderId: 1,
          status: "RECEIVED"
        }
      });
      expect(prismaMock.service_ServiceOrder.create).toHaveBeenCalledTimes(2);
      expect(proposalRepositoryMock.createByCondition).toHaveBeenCalledWith({
        title: 'Serviço para 1',
        description: '',
        totalAmount: 300,
        serviceOrders: {
          connect: [{ id: 1 }]
        },
        client: {
          connect: { id: 1 }
        }
      });
      expect(result).toBeInstanceOf(ServiceOrder);
      expect(result.services).toHaveLength(2);
    });
  });

  describe('findById', () => {
    it('deve retornar uma ordem de serviço quando encontrada', async () => {
      const mockOrder = {
        id: 1,
        description: 'Test order',
        status: [{ status: 'RECEIVED' }],
        mechanic: { id: 'mechanic-1', user: { id: 'user-1', name: 'Marta' } },
      };
      prismaMock.service_Order.findUnique.mockResolvedValue(mockOrder);

      const result = await serviceOrderRepository.findById(1);

      expect(prismaMock.service_Order.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        include: {
          services: {
            include: { service: { include: { serviceResources: true } } },
          },
          vehicle: true,
          mechanic: { include: { user: { select: { id: true, name: true } } } },
          proposal: true,
          status: { orderBy: { createdAt: 'asc' } },
        },
      });
      expect(result).toBeInstanceOf(ServiceOrder);
      expect(result.mechanic).toEqual(mockOrder.mechanic);
    });

    it('deve retornar null quando ordem de serviço não for encontrada', async () => {
      prismaMock.service_Order.findUnique.mockResolvedValue(null);

      const result = await serviceOrderRepository.findById(999);

      expect(result).toBeNull();
    });
  });

  describe('findAll', () => {
    it('deve retornar todas as ordens de serviço', async () => {
      const mockOrders = [
        {
          id: 1,
          description: 'Order 1',
          status: [{ status: 'RECEIVED' }]
        },
        {
          id: 2,
          description: 'Order 2',
          status: [{ status: 'IN_PROGRESS' }]
        },
      ];
      prismaMock.service_Order.findMany.mockResolvedValue(mockOrders);

      const result = await serviceOrderRepository.findAll();

      expect(prismaMock.service_Order.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { createdAt: 'asc' },
        include: {
          services: { include: { service: true } },
          vehicle: true,
          proposal: true,
          status: { orderBy: { createdAt: 'asc' } },
        },
      });
      expect(result).toHaveLength(2);
      for (const order of result) {
        expect(order).toBeInstanceOf(ServiceOrder);
      }
    });

    it('deve aplicar filtros (where) e ordenação (orderBy) quando fornecidos nas opções', async () => {
      const mockOrders = [{ id: 3, description: 'Order Filtrada', status: [] }];
      prismaMock.service_Order.findMany.mockResolvedValue(mockOrders);

      const customOptions = {
        where: {
          status: { name: { notIn: ['FINISHED', 'DELIVERED', 'CANCELLED'] } }
        },
        orderBy: {
          createdAt: 'desc'
        }
      };
      const result = await serviceOrderRepository.findAll(customOptions);

      expect(prismaMock.service_Order.findMany).toHaveBeenCalledWith({
        where: customOptions.where,
        orderBy: customOptions.orderBy,
        include: {
          services: { include: { service: true } },
          vehicle: true,
          proposal: true,
          status: { orderBy: { createdAt: 'asc' } },
        },
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toBeInstanceOf(ServiceOrder);
    });
  });

  describe('update', () => {
    it('deve atualizar ordem de serviço e gerenciar serviços', async () => {
      const mockData = {
        description: 'Updated order',
        services: [1, 3],
      };
      const mockCurrentServices = [
        { serviceOrderId: 1, serviceId: 1 },
        { serviceOrderId: 1, serviceId: 2 },
      ];
      const mockUpdatedOrder = {
        id: 1,
        description: 'Updated order',
        services: [{ serviceId: 1 }, { serviceId: 3 }],
        status: [{ status: 'RECEIVED' }]
      };

      prismaMock.service_ServiceOrder.findMany.mockResolvedValue(mockCurrentServices);
      prismaMock.service_Order.update.mockResolvedValue(mockUpdatedOrder);

      const result = await serviceOrderRepository.update(1, mockData);

      expect(prismaMock.service_ServiceOrder.findMany).toHaveBeenCalledWith({
        where: { serviceOrderId: 1 },
      });
      expect(prismaMock.service_ServiceOrder.create).toHaveBeenCalledWith({
        data: {
          serviceOrderId: 1,
          serviceId: 3,
        },
      });
      expect(prismaMock.service_ServiceOrder.deleteMany).toHaveBeenCalledWith({
        where: {
          serviceOrderId: 1,
          serviceId: 2,
        },
      });
      expect(prismaMock.service_Order.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { description: 'Updated order' },
        include: {
          services: { include: { service: true } },
          vehicle: true,
          proposal: true,
          status: { orderBy: { createdAt: 'asc' } }
        },
      });
      expect(result).toBeInstanceOf(ServiceOrder);
    });
  });

  describe('defineStatus', () => {
    const include = {
      serviceOrder: {
        include: {
          services: { include: { service: { include: { serviceResources: true } } } },
          vehicle: true,
          proposal: true,
          status: { orderBy: { createdAt: 'asc' } }
        }
      }
    };
    const history = {
      serviceOrder: { id: 1, status: [{ status: 'FINISHED' }], services: [], vehicle: {}, proposal: null }
    };

    it('deve registrar o histórico sem movimentar estoque', async () => {
      prismaMock.service_Order_Status_History.findFirst.mockResolvedValue(null);
      prismaMock.service_Order_Status_History.create.mockResolvedValue(history);

      const result = await serviceOrderRepository.defineStatus(1, 'FINISHED');

      expect(prismaMock.service_Order_Status_History.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { serviceOrderId: 1 } })
      );
      expect(prismaMock.service_Order_Status_History.create).toHaveBeenCalledWith({
        data: { status: 'FINISHED', serviceOrderId: 1 },
        include
      });
      expect(prismaMock.stockTransaction.create).not.toHaveBeenCalled();
      expect(prismaMock.inventory.update).not.toHaveBeenCalled();
      expect(result).toBeInstanceOf(ServiceOrder);
    });

    it('deve gravar a observação quando informada', async () => {
      prismaMock.service_Order_Status_History.findFirst.mockResolvedValue({ status: 'RECEIVED', createdAt: new Date() });
      prismaMock.service_Order_Status_History.create.mockResolvedValue({ ...history, createdAt: new Date() });

      await serviceOrderRepository.defineStatus(1, 'CANCELLED', 'Orçamento recusado');

      expect(prismaMock.service_Order_Status_History.create).toHaveBeenCalledWith({
        data: { status: 'CANCELLED', serviceOrderId: 1, observation: 'Orçamento recusado' },
        include
      });
    });
  });

  describe('restore', () => {
    it('deve restaurar uma ordem de serviço', async () => {
      const mockOrder = {
        id: 1,
        deletedAt: null,
        status: [{ status: 'RECEIVED' }]
      };
      prismaMock.service_Order.update.mockResolvedValue(mockOrder);

      const result = await serviceOrderRepository.restore(1);

      expect(prismaMock.service_Order.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { deletedAt: null },
        include: {
          services: { include: { service: true } },
          proposal: true,
          status: { orderBy: { createdAt: 'asc' } }
        },
      });
      expect(result).toBeInstanceOf(ServiceOrder);
    });
  });

  describe('delete', () => {
    it('deve fazer exclusão lógica de uma ordem de serviço', async () => {
      await serviceOrderRepository.delete(1);

      expect(prismaMock.service_Order.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { deletedAt: expect.any(Date) },
      });
    });
  });

  describe('setMechanic', () => {
    it('deve atribuir um mecânico à ordem de serviço', async () => {
      const mockOrder = {
        id: 1,
        mechanicId: 1,
        status: [{ status: 'RECEIVED' }]
      };
      prismaMock.service_Order.update.mockResolvedValue(mockOrder);

      const result = await serviceOrderRepository.setMechanic(1, 1);

      expect(prismaMock.service_Order.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { mechanicId: 1 },
        include: {
          services: { include: { service: true } },
          mechanic: { include: { user: true } },
          proposal: true,
          status: { orderBy: { createdAt: 'asc' } },
        },
      });
      expect(result).toBeInstanceOf(ServiceOrder);
    });
  });

  describe('findByClientId', () => {
    it('deve retornar ordens de serviço para um cliente', async () => {
      const mockOrders = [
        {
          id: 1,
          vehicle: { clientId: 1 },
          status: [{ status: 'RECEIVED' }]
        },
        {
          id: 2,
          vehicle: { clientId: 1 },
          status: [{ status: 'IN_PROGRESS' }]
        },
      ];
      prismaMock.service_Order.findMany.mockResolvedValue(mockOrders);

      const result = await serviceOrderRepository.findByClientId(1);

      expect(prismaMock.service_Order.findMany).toHaveBeenCalledWith({
        where: { vehicle: { clientId: 1 }, deletedAt: null },
        include: {
          services: { include: { service: true } },
          vehicle: true,
          proposal: true,
          status: { orderBy: { createdAt: 'asc' } },
        },
      });
      expect(result).toHaveLength(2);
      for (const order of result) {
        expect(order).toBeInstanceOf(ServiceOrder);
      }
    });
  });

  describe('past30days', () => {
    it('deve retornar ordens de serviço dos últimos 30 dias com status FINISHED', async () => {
      const mockOrders = [
        {
          id: 1,
          createdAt: new Date(),
          status: [{ status: 'FINISHED' }]
        },
        {
          id: 2,
          createdAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
          status: [{ status: 'FINISHED' }]
        },
      ];

      prismaMock.service_Order.findMany.mockResolvedValue(mockOrders);

      const result = await serviceOrderRepository.past30days();

      expect(prismaMock.service_Order.findMany).toHaveBeenCalledWith({
        where: {
          createdAt: {
            gte: expect.any(Date),
            lte: expect.any(Date),
          },
          status: {
            some: {
              status: "FINISHED"
            }
          }
        },
        include: {
          status: { orderBy: { createdAt: 'asc' } }
        }
      });
      expect(result).toHaveLength(2);
      for (const order of result) {
        expect(order).toBeInstanceOf(ServiceOrder);
      }
    });

    it('deve retornar array vazio quando não houver ordens nos últimos 30 dias', async () => {
      prismaMock.service_Order.findMany.mockResolvedValue([]);

      const result = await serviceOrderRepository.past30days();

      expect(result).toEqual([]);
    });
  });
});