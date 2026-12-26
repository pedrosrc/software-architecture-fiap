import { ServiceOrderWorkflow } from '../../../../../src/contexts/workshop/service_order/application/services/service_order_workflow.service.js';
import eventBus from '../../../../../src/shared/events/event-bus.js';

const at = (status, minute) => ({ status, createdAt: new Date(2026, 0, 1, 0, minute) });
const serviceOrder = (overrides = {}) => ({
  id: 'os1',
  stockReservedAt: null,
  vehicle: { clientId: 'c1' },
  proposal: { id: 'p1' },
  status: [at('RECEIVED', 0)],
  services: [
    { service: { serviceResources: [{ resourceId: 'r1', quantity: 2 }] } },
    { service: { serviceResources: [{ resourceId: 'r1', quantity: 1 }] } },
  ],
  ...overrides,
});

describe('ServiceOrderWorkflow', () => {
  let repository;
  let stockReservation;
  let proposalIssuer;
  let workflow;
  let published;

  beforeEach(() => {
    repository = {
      defineStatus: jest.fn(async (id, status) => serviceOrder({ status: [at(status, 1)] })),
      markStockReserved: jest.fn(),
      clearStockReservation: jest.fn(),
      findIdsByProposal: jest.fn(),
      findById: jest.fn(),
      lock: jest.fn(),
    };
    stockReservation = { withdraw: jest.fn().mockResolvedValue('tx1'), giveBack: jest.fn() };
    proposalIssuer = { ensureForServiceOrder: jest.fn() };
    workflow = new ServiceOrderWorkflow({
      serviceOrderRepository: repository,
      clientRepository: { findById: jest.fn().mockResolvedValue({ user: { email: 'a@example.com' } }) },
      stockReservation,
      proposalIssuer,
      proposalRepository: { recalculateTotal: jest.fn() },
    });
    published = [];
    eventBus.removeAllListeners();
    eventBus.on('Order:StatusUpdated', (data) => published.push(['status', data.newStatus]));
    eventBus.on('Order:Closed', (data) => published.push(['closed', data.proposalId]));
  });

  it('reserva estoque e garante o orçamento ao aguardar aprovação', async () => {
    await workflow.transition(serviceOrder(), 'WAITING_APPROVAL');

    expect(stockReservation.withdraw).toHaveBeenCalledWith({ r1: 3 });
    expect(repository.markStockReserved).toHaveBeenCalledWith('os1', 'tx1');
    expect(proposalIssuer.ensureForServiceOrder).toHaveBeenCalled();
    expect(published).toEqual([['status', 'WAITING_APPROVAL']]);
  });

  it('não baixa o estoque duas vezes', async () => {
    await workflow.transition(serviceOrder({ stockReservedAt: new Date() }), 'FINISHED');

    expect(stockReservation.withdraw).not.toHaveBeenCalled();
    expect(published).toEqual([['closed', 'p1'], ['status', 'FINISHED']]);
  });

  it('devolve o estoque reservado ao cancelar', async () => {
    await workflow.transition(serviceOrder({ stockReservedAt: new Date(), stockReservationId: 'tx1' }), 'CANCELLED');

    expect(stockReservation.giveBack).toHaveBeenCalledWith('tx1');
    expect(repository.clearStockReservation).toHaveBeenCalledWith('os1');
  });

  it('não devolve estoque que nunca foi reservado', async () => {
    await workflow.transition(serviceOrder(), 'CANCELLED');

    expect(stockReservation.giveBack).not.toHaveBeenCalled();
  });

  it('aplica a decisão somente às ordens abertas', async () => {
    repository.findIdsByProposal.mockResolvedValue(['open', 'finished', 'deleted']);
    repository.findById.mockImplementation(async (id) => ({
      open: serviceOrder({ id: 'open' }),
      finished: serviceOrder({ status: [at('FINISHED', 0)] }),
      deleted: serviceOrder({ deletedAt: new Date() }),
    })[id]);

    await workflow.applyProposalDecision('p1', 'ACCEPTED');

    expect(repository.defineStatus).toHaveBeenCalledTimes(1);
    expect(repository.defineStatus).toHaveBeenCalledWith('open', 'IN_PROGRESS', 'Orçamento aprovado');
  });
});
