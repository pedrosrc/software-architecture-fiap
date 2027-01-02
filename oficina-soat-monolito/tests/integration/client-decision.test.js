import { api, createAdmin, createCatalog, cpfFor, defineStatus, prisma, resetDatabase, stockOf } from './support.js'

let admin
let catalog
let seed = 100

async function createClient() {
  seed += 1
  const registered = await api
    .post('/auth/register')
    .send({
      email: `decisao${seed}@example.com`,
      password: 'senha-ficticia',
      name: 'Ana',
      role: 'CLIENT',
      phone: '11987654321',
      document: cpfFor(seed),
    })
    .expect(201)
  const auth = { Authorization: `Bearer ${registered.body.access_token}` }
  const vehicle = await api
    .post('/vehicles')
    .set(auth)
    .send({ make: 'Fiat', model: 'Uno', year: 2015, vin: `VIN-${seed}`, licensePlate: `DEC1A${seed - 90}` })
    .expect(201)
  return { auth, vehicleId: vehicle.body.id }
}

async function quotedOrder(client) {
  const order = await api
    .post('/service-orders')
    .set(admin)
    .send({ vehicleId: client.vehicleId, services: [catalog.serviceId], description: 'Barulho no freio' })
    .expect(201)
  await defineStatus(admin, order.body.id, 'IN_DIAGNOSIS').expect(200)
  await defineStatus(admin, order.body.id, 'WAITING_APPROVAL').expect(200)
  const { proposalId } = await prisma.service_Order.findUnique({ where: { id: order.body.id } })
  const shown = { total: 150, orders: [{ id: order.body.id, serviceIds: [catalog.serviceId] }] }
  return { orderId: order.body.id, budgetId: proposalId, shown }
}

const decide = (auth, budgetId, body) => api.post(`/proposals/${budgetId}/decision`).set(auth).send(body)
const budgetStatus = async (id) => (await prisma.proposal.findUnique({ where: { id } })).status
const latestStatus = (serviceOrderId) =>
  prisma.service_Order_Status_History.findFirst({ where: { serviceOrderId }, orderBy: { createdAt: 'desc' } })

beforeEach(async () => {
  await resetDatabase()
  admin = await createAdmin()
  catalog = await createCatalog(admin, { stock: 10 })
})

afterAll(() => prisma.$disconnect())

describe('decisão de orçamento pelo portal do cliente', () => {
  it('aprova uma única vez e inicia a execução', async () => {
    const client = await createClient()
    const { orderId, budgetId, shown } = await quotedOrder(client)

    await decide(client.auth, budgetId, { status: 'ACCEPTED', ...shown }).expect(204)
    await decide(client.auth, budgetId, { status: 'ACCEPTED', ...shown }).expect(409)

    expect(await budgetStatus(budgetId)).toBe('ACCEPTED')
    expect(await latestStatus(orderId)).toMatchObject({
      status: 'IN_PROGRESS',
      observation: 'Orçamento aprovado pelo cliente no portal',
    })
  })

  it('recusa com o motivo, cancela a ordem e devolve o estoque', async () => {
    const client = await createClient()
    const { orderId, budgetId, shown } = await quotedOrder(client)

    await decide(client.auth, budgetId, { status: 'REFUSED', reason: 'Vou esperar', ...shown }).expect(204)

    expect(await budgetStatus(budgetId)).toBe('REFUSED')
    expect(await latestStatus(orderId)).toMatchObject({
      status: 'CANCELLED',
      observation: 'Orçamento recusado pelo cliente no portal: Vou esperar',
    })
    expect(await stockOf(catalog.resourceId)).toBe(10)
  })

  it('não decide quando o valor apresentado está desatualizado', async () => {
    const client = await createClient()
    const { budgetId, shown } = await quotedOrder(client)

    await decide(client.auth, budgetId, { status: 'ACCEPTED', ...shown, total: 99 }).expect(409)

    expect(await budgetStatus(budgetId)).toBe('PENDING')
  })

  it('exige a decisão, o total e as ordens apresentadas', async () => {
    const client = await createClient()
    const { budgetId, shown } = await quotedOrder(client)

    await decide(client.auth, budgetId, { status: 'ACCEPTED' }).expect(400)
    await decide(client.auth, budgetId, { status: 'PENDING', ...shown }).expect(400)
    await decide(client.auth, budgetId, { status: 'ACCEPTED', total: 150, orders: [{}] }).expect(400)

    expect(await budgetStatus(budgetId)).toBe('PENDING')
  })

  it('não alcança orçamento de outro cliente nem atende a equipe', async () => {
    const owner = await createClient()
    const intruder = await createClient()
    const { budgetId, shown } = await quotedOrder(owner)

    await decide(intruder.auth, budgetId, { status: 'ACCEPTED', ...shown }).expect(404)
    await decide(admin, budgetId, { status: 'ACCEPTED', ...shown }).expect(403)

    expect(await budgetStatus(budgetId)).toBe('PENDING')
  })
})
