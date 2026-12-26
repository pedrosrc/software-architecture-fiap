import { randomUUID } from 'node:crypto'
import { api, prisma, resetDatabase, createAdmin, createCatalog, orderPayload, defineStatus, orderState } from './support.js'

jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: jest.fn() }) }))

const bearer = (token) => ({ Authorization: `Bearer ${token}` })

const logins = {
  '/auth/cpf': async (customer) => {
    const response = await api.post('/auth/cpf').send({ cpf: customer.document }).expect(200)
    return bearer(response.body.token)
  },
  '/auth/login': async (customer) => {
    const response = await api.post('/auth/login').send(customer.credentials).expect(200)
    return bearer(response.body.access_token)
  },
}

async function createCustomer(admin, serviceId, document, suffix) {
  const payload = orderPayload([serviceId], { document, suffix })
  const order = await api.post('/service-orders/full').set(admin).send(payload).expect(201)
  await defineStatus(admin, order.body.id, 'IN_DIAGNOSIS').expect(200)
  await defineStatus(admin, order.body.id, 'WAITING_APPROVAL').expect(200)

  const { vehicleId, proposalId } = await orderState(order.body.id)
  const { clientId } = await prisma.vehicle.findUniqueOrThrow({ where: { id: vehicleId } })

  return {
    document,
    credentials: { email: payload.client.user.email, password: payload.client.user.password },
    clientId,
    vehicleId,
    proposalId,
    orderId: order.body.id,
  }
}

function snapshot() {
  const byId = { orderBy: { id: 'asc' } }
  return Promise.all([
    prisma.user.findMany(byId),
    prisma.client.findMany(byId),
    prisma.address.findMany(byId),
    prisma.vehicle.findMany(byId),
    prisma.proposal.findMany(byId),
  ])
}

function newVehicle(suffix, extra = {}) {
  return { make: 'VW', model: 'Gol', year: 2018, vin: `VIN-EXTRA-${suffix}`, licensePlate: `XYZ1A2${suffix}`, ...extra }
}

function expectNoInternalData(body) {
  const serialized = JSON.stringify(body)
  expect(serialized).not.toMatch(/password|refresh|\$2[aby]\$/i)
}

describe.each(Object.keys(logins))('posse do perfil CLIENT com token de %s', (loginRoute) => {
  let admin
  let owner
  let other
  let auth

  beforeAll(async () => {
    await resetDatabase()
    admin = await createAdmin()
    const { serviceId } = await createCatalog(admin, { stock: 20 })
    owner = await createCustomer(admin, serviceId, '52998224725', '1')
    other = await createCustomer(admin, serviceId, '11144477735', '2')
    auth = await logins[loginRoute](owner)
  })

  afterAll(() => prisma.$disconnect())

  async function expectHidden(send) {
    const before = await snapshot()
    const foreign = await send(other).expect(404)
    const missing = await send({
      clientId: randomUUID(),
      vehicleId: randomUUID(),
      proposalId: randomUUID(),
      document: '39053344705',
    }).expect(404)

    expect(foreign.body).toEqual(missing.body)
    expect(await snapshot()).toEqual(before)
  }

  it('lê o próprio cadastro sem dados internos', async () => {
    const response = await api.get(`/clients/${owner.clientId}`).set(auth).expect(200)

    expect(response.body.id).toBe(owner.clientId)
    expectNoInternalData(response.body)
  })

  it('não revela cadastro de terceiro por id nem por documento', async () => {
    await expectHidden((target) => api.get(`/clients/${target.clientId}`).set(auth))
    await expectHidden((target) => api.post('/clients/findByDocument').set(auth).send({ document: target.document }))

    const own = await api.post('/clients/findByDocument').set(auth).send({ document: owner.document }).expect(200)
    expect(own.body.id).toBe(owner.clientId)
    expectNoInternalData(own.body)
  })

  it('não lista, não cria e não restaura cadastros', async () => {
    const before = await snapshot()

    await api.get('/clients').set(auth).expect(403)
    await api.post('/clients').set(auth).send(orderPayload([], { document: '39053344705', suffix: '9' }).client).expect(403)
    await api.patch(`/clients/${owner.clientId}/restore`).set(auth).expect(403)
    await api.patch(`/clients/${other.clientId}/restore`).set(auth).expect(403)

    expect(await snapshot()).toEqual(before)
  })

  it('não altera nem exclui cadastro de terceiro', async () => {
    await expectHidden((target) => api.patch(`/clients/${target.clientId}`).set(auth).send({ phone: '000' }))
    await expectHidden((target) => api.delete(`/clients/${target.clientId}`).set(auth))
  })

  it('atualiza o próprio cadastro ignorando campos não permitidos', async () => {
    const before = await prisma.client.findUniqueOrThrow({ where: { id: owner.clientId } })
    const foreign = await prisma.client.findUniqueOrThrow({ where: { id: other.clientId } })

    const response = await api
      .patch(`/clients/${owner.clientId}`)
      .set(auth)
      .send({
        phone: '11888887777',
        userId: foreign.userId,
        addressId: foreign.addressId,
        deletedAt: new Date().toISOString(),
        id: randomUUID(),
        user: { update: { role: 'ADMIN' } },
        vehicles: { connect: { id: other.vehicleId } },
        address: { city: 'Campinas', client: { connect: { id: other.clientId } } },
      })
      .expect(200)

    const after = await prisma.client.findUniqueOrThrow({
      where: { id: owner.clientId },
      include: { user: true, address: true, vehicles: true },
    })
    expect(after).toMatchObject({ phone: '11888887777', userId: before.userId, addressId: before.addressId, deletedAt: null })
    expect(after.address.city).toBe('Campinas')
    expect(after.user.role).toBe('CLIENT')
    expect(after.vehicles.map(({ id }) => id)).toEqual([owner.vehicleId])
    expectNoInternalData(response.body)
  })

  it('lista e lê somente os próprios veículos', async () => {
    const list = await api.get('/vehicles').set(auth).expect(200)
    expect(list.body.map(({ id }) => id)).toEqual([owner.vehicleId])

    await api.get(`/vehicles/${owner.vehicleId}`).set(auth).expect(200)
    await expectHidden((target) => api.get(`/vehicles/${target.vehicleId}`).set(auth))
  })

  it('não altera, exclui ou restaura veículo de terceiro', async () => {
    await expectHidden((target) => api.patch(`/vehicles/${target.vehicleId}`).set(auth).send({ model: 'Invadido' }))
    await expectHidden((target) =>
      api.patch(`/vehicles/${target.vehicleId}`).set(auth).send({ clientId: owner.clientId }))
    await expectHidden((target) => api.delete(`/vehicles/${target.vehicleId}`).set(auth))
    await api.patch(`/vehicles/${other.vehicleId}/restore`).set(auth).expect(403)
  })

  it('cria e altera veículo sempre no próprio cadastro', async () => {
    const created = await api
      .post('/vehicles')
      .set(auth)
      .send(newVehicle('3', {
        clientId: other.clientId,
        id: other.vehicleId,
        deletedAt: new Date().toISOString(),
        client: { connect: { id: other.clientId } },
        serviceOrders: { connect: { id: other.orderId } },
      }))
      .expect(201)

    await api
      .patch(`/vehicles/${created.body.id}`)
      .set(auth)
      .send({ model: 'Voyage', clientId: other.clientId, client: { connect: { id: other.clientId } } })
      .expect(200)

    const stored = await prisma.vehicle.findUniqueOrThrow({
      where: { id: created.body.id },
      include: { serviceOrders: true },
    })
    expect(stored).toMatchObject({ clientId: owner.clientId, model: 'Voyage', deletedAt: null, serviceOrders: [] })

    await api.delete(`/vehicles/${created.body.id}`).set(auth).expect(204)
    await api.patch(`/vehicles/${created.body.id}`).set(auth).send({ model: 'Gol' }).expect(400)
    await api.patch(`/vehicles/${created.body.id}/restore`).set(auth).expect(403)
    await api.patch(`/vehicles/${created.body.id}/restore`).set(admin).expect(200)
  })

  it('lista somente as próprias ordens de serviço', async () => {
    const response = await api.get(`/service-orders/client/${owner.clientId}`).set(auth).expect(200)

    expect(response.body.map(({ id }) => id)).toEqual([owner.orderId])
    expectNoInternalData(response.body)
    await expectHidden((target) => api.get(`/service-orders/client/${target.clientId}`).set(auth))
  })

  it('lê somente os próprios orçamentos', async () => {
    const response = await api.get(`/proposals/${owner.proposalId}`).set(auth).expect(200)

    expect(response.body.id).toBe(owner.proposalId)
    expectNoInternalData(response.body)
    await expectHidden((target) => api.get(`/proposals/${target.proposalId}`).set(auth))
  })

  it('não dá acesso algum a um usuário CLIENT sem cadastro de cliente', async () => {
    const registered = await api
      .post('/auth/register')
      .send({ email: 'semcadastro@example.com', name: 'Sem Cadastro', password: 'senha-ficticia', role: 'CLIENT' })
      .expect(201)
    const stranger = bearer(registered.body.access_token)
    const before = await snapshot()

    const vehicles = await api.get('/vehicles').set(stranger).expect(200)
    expect(vehicles.body).toEqual([])
    await api.post('/vehicles').set(stranger).send(newVehicle('4', { clientId: owner.clientId })).expect(404)
    await api.get(`/vehicles/${owner.vehicleId}`).set(stranger).expect(404)
    await api.patch(`/vehicles/${owner.vehicleId}`).set(stranger).send({ model: 'X' }).expect(404)
    await api.delete(`/vehicles/${owner.vehicleId}`).set(stranger).expect(404)
    await api.get(`/clients/${owner.clientId}`).set(stranger).expect(404)
    await api.patch(`/clients/${owner.clientId}`).set(stranger).send({ phone: '0' }).expect(404)
    await api.delete(`/clients/${owner.clientId}`).set(stranger).expect(404)
    await api.post('/clients/findByDocument').set(stranger).send({ document: owner.document }).expect(404)
    await api.get(`/service-orders/client/${owner.clientId}`).set(stranger).expect(404)
    await api.get(`/proposals/${owner.proposalId}`).set(stranger).expect(404)

    expect(await snapshot()).toEqual(before)
  })

  it('mantém o acesso da equipe a registros de qualquer cliente', async () => {
    await api.get(`/clients/${other.clientId}`).set(admin).expect(200)
    await api.get(`/vehicles/${other.vehicleId}`).set(admin).expect(200)
    await api.get(`/proposals/${other.proposalId}`).set(admin).expect(200)
    await api.get(`/service-orders/client/${other.clientId}`).set(admin).expect(200)
  })

  it('permite excluir o próprio cadastro e invalida o token', async () => {
    await api.delete(`/clients/${owner.clientId}`).set(auth).expect(204)

    await api.get(`/clients/${owner.clientId}`).set(auth).expect(401)
    await api.patch(`/clients/${owner.clientId}/restore`).set(admin).expect(200)
  })
})

describe('lista de campos permitidos para a equipe', () => {
  let admin

  beforeAll(async () => {
    await resetDatabase()
    admin = await createAdmin()
  })

  afterAll(() => prisma.$disconnect())

  it('ignora campos internos e relações em serviços e insumos', async () => {
    const forbidden = { id: randomUUID(), deletedAt: new Date().toISOString(), createdAt: '2000-01-01T00:00:00.000Z' }
    const { resourceId, serviceId } = await createCatalog(admin, { stock: 0 })

    await api.patch(`/resources/${resourceId}`).set(admin).send({ ...forbidden, price: 11, inventory: { create: { quantity: 99 } } }).expect(200)
    await api.patch(`/services/${serviceId}`).set(admin).send({ price: 200, serviceOrders: { create: {} } }).expect(200)

    const resource = await prisma.resource.findUniqueOrThrow({ where: { id: resourceId }, include: { inventory: true } })
    const service = await prisma.service.findUniqueOrThrow({ where: { id: serviceId }, include: { serviceOrders: true } })
    expect(resource).toMatchObject({ price: 11, deletedAt: null, inventory: null })
    expect(service).toMatchObject({ price: 200, serviceOrders: [] })
  })

  it('ignora relações aninhadas em mecânicos e usuários', async () => {
    const mechanic = await api
      .post('/mechanics')
      .set(admin)
      .send({ user: { email: 'mecanico@example.com', name: 'Mecanico', password: 'senha-ficticia' }, serviceOrders: { create: {} } })
      .expect(201)
    const { userId } = await prisma.mechanic.findUniqueOrThrow({ where: { id: mechanic.body.id } })

    await api.patch(`/mechanics/${mechanic.body.id}`).set(admin).send({ serviceOrders: { create: {} } }).expect(200)
    await api
      .patch(`/users/${userId}`)
      .set(admin)
      .send({ name: 'Novo Nome', client: { create: { phone: '1' } }, refreshTokens: { create: {} } })
      .expect(200)

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { client: true } })
    expect(user).toMatchObject({ name: 'Novo Nome', client: null })
    expect(await prisma.service_Order.count()).toBe(0)
  })
})
