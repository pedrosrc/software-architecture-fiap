import { ownerScope, ownClient, ownedByClient, whenOwned } from '../../../src/shared/auth/ownership.js'
import { VehicleService } from '../../../src/contexts/workshop/vehicle/application/services/vehicle.service.js'
import { ClientService } from '../../../src/contexts/identity/client/application/services/client.service.js'
import { ProposalService } from '../../../src/contexts/billing/proposal/application/services/proposal.service.js'
import { ServiceOrderService } from '../../../src/contexts/workshop/service_order/application/services/service_order.service.js'

jest.mock('../../../src/shared/database/transaction.js', () => ({ runInTransaction: (work) => work() }))

const scope = { userId: 'user-1', deletedAt: null }

describe('ownerScope', () => {
  it.each(['ADMIN', 'MECHANIC'])('não restringe o perfil %s', (role) => {
    expect(ownerScope({ id: 'staff', role })).toBeNull()
  })

  it.each(['CLIENT', 'OUTRO', undefined])('restringe o perfil %s ao próprio usuário', (role) => {
    expect(ownerScope({ id: 'user-1', role })).toEqual(scope)
  })

  it.each([undefined, {}, { role: 'CLIENT' }])('falha fechado sem usuário identificado: %p', (user) => {
    expect(() => ownerScope(user)).toThrow()
  })

  it('monta os filtros de consulta', () => {
    expect(ownClient(scope)).toEqual(scope)
    expect(ownClient(null)).toEqual({})
    expect(ownedByClient(scope)).toEqual({ client: scope })
    expect(ownedByClient(null)).toEqual({})
  })
})

describe('whenOwned', () => {
  it('não executa a escrita quando o registro não é do usuário', async () => {
    const work = jest.fn()

    const result = await whenOwned(scope, { lock: async () => false, message: 'Não encontrado' }, work)

    expect(result).toEqual({ errors: ['Não encontrado'], notFound: true })
    expect(work).not.toHaveBeenCalled()
  })

  it('não consulta posse quando o acesso é irrestrito', async () => {
    const lock = jest.fn()

    await whenOwned(null, { lock, message: 'x' }, async () => 'ok')

    expect(lock).not.toHaveBeenCalled()
  })
})

describe('VehicleService com perfil CLIENT', () => {
  const repository = {
    lockOwned: jest.fn().mockResolvedValue(false),
    findOwned: jest.fn().mockResolvedValue(null),
    findAll: jest.fn().mockResolvedValue([]),
    update: jest.fn(),
    softDelete: jest.fn(),
    create: jest.fn(),
  }
  const clients = { lockOwnedByUser: jest.fn().mockResolvedValue(null) }
  const service = new VehicleService(repository, clients)

  it('não grava em veículo alheio', async () => {
    await expect(service.update('v', { model: 'x' }, scope)).resolves.toMatchObject({ notFound: true })
    await expect(service.delete('v', scope)).resolves.toMatchObject({ notFound: true })
    await expect(service.get('v', scope)).resolves.toEqual({ errors: ['Veículo não encontrado'] })
    expect(repository.update).not.toHaveBeenCalled()
    expect(repository.softDelete).not.toHaveBeenCalled()
  })

  it('não cria veículo para usuário sem cadastro de cliente', async () => {
    await expect(service.create({ clientId: 'outro' }, scope)).resolves.toMatchObject({ notFound: true })
    expect(repository.create).not.toHaveBeenCalled()
  })

  it('substitui o clientId informado pelo do próprio cadastro', async () => {
    clients.lockOwnedByUser.mockResolvedValueOnce({ id: 'meu' })
    const createValidated = jest.spyOn(service, 'createValidated').mockResolvedValueOnce({})

    await service.create({ make: 'VW', clientId: 'outro', deletedAt: 'x' }, scope)

    expect(createValidated).toHaveBeenCalledWith({ make: 'VW', clientId: 'meu' })
  })

  it('lista com o filtro de posse', async () => {
    await service.list(scope)

    expect(repository.findAll).toHaveBeenCalledWith(scope)
  })
})

describe('consultas de terceiros', () => {
  const clients = {
    findOwned: jest.fn().mockResolvedValue(null),
    lockOwned: jest.fn().mockResolvedValue(false),
    findByDocument: jest.fn().mockResolvedValue(null),
    update: jest.fn(),
    softDelete: jest.fn(),
  }

  it('oculta e não altera o cadastro alheio', async () => {
    const service = new ClientService(clients, {})

    await expect(service.get('c', scope)).resolves.toEqual({ errors: ['Client não encontrado'] })
    await expect(service.update('c', { phone: '1' }, scope)).resolves.toMatchObject({ notFound: true })
    await expect(service.delete('c', scope)).resolves.toMatchObject({ notFound: true })
    await expect(service.findByDocument('123', scope)).resolves.toEqual({ errors: [{ error: 'Client not found' }] })
    expect(clients.findByDocument).toHaveBeenCalledWith('123', scope)
    expect(clients.update).not.toHaveBeenCalled()
    expect(clients.softDelete).not.toHaveBeenCalled()
  })

  it('oculta o orçamento alheio', async () => {
    const service = new ProposalService({ findOwned: async () => null }, clients, {}, {})

    await expect(service.get('p', scope)).resolves.toEqual({ errors: ['Orçamento não encontrado'] })
  })

  it('não consulta as ordens de um cliente alheio', async () => {
    const orders = { findByClientId: jest.fn() }
    const service = new ServiceOrderService(orders, {}, {}, {}, clients)

    await expect(service.listByClient('c', scope)).resolves.toEqual({ errors: ['Cliente não encontrado.'] })
    expect(orders.findByClientId).not.toHaveBeenCalled()
  })
})
