import { api, createAdmin, createCatalog, cpfFor, decide, defineStatus, prisma, resetDatabase } from './support.js'
import { generateToken } from '../../src/shared/auth/jwt.service.js'

let admin
let catalog
let seed = 0

async function createClient() {
  seed += 1
  const email = `ordens${seed}@example.com`
  const registered = await api
    .post('/auth/register')
    .send({ email, password: 'senha-ficticia', name: 'Ana', role: 'CLIENT', phone: '11987654321', document: cpfFor(seed) })
    .expect(201)
  const auth = { Authorization: `Bearer ${registered.body.access_token}` }
  const user = await prisma.user.findUnique({ where: { email } })
  const token = generateToken({ id: user.id, type: 'assistant', conversationId: 'conversa' }, '2m')
  const vehicle = await api
    .post('/vehicles')
    .set(auth)
    .send({ make: 'Fiat', model: 'Uno', year: 2015, vin: `VIN-${seed}`, licensePlate: `ABC1D${10 + seed}` })
    .expect(201)
  return { auth, assistant: { Authorization: `Bearer ${token}` }, vehicleId: vehicle.body.id }
}

const openOrder = async (client, description = 'Barulho no freio') =>
  (
    await api
      .post('/service-orders')
      .set(admin)
      .send({ vehicleId: client.vehicleId, services: [catalog.serviceId], description })
      .expect(201)
  ).body.id

const orders = (client, path = '') => api.get(`/assistant/tools/orders${path}`).set(client.assistant)

beforeEach(async () => {
  await resetDatabase()
  admin = await createAdmin()
  catalog = await createCatalog(admin, { stock: 10 })
})

afterAll(() => prisma.$disconnect())

describe('ordens pelo assistente', () => {
  it('mostra situação, serviços, orçamento e histórico sem dados internos', async () => {
    const client = await createClient()
    const orderId = await openOrder(client)
    await defineStatus(admin, orderId, 'IN_DIAGNOSIS').expect(200)
    await defineStatus(admin, orderId, 'WAITING_APPROVAL').expect(200)

    const { body } = await orders(client, `/${orderId}`).expect(200)

    expect(body).toEqual({
      id: orderId,
      description: 'Barulho no freio',
      openedAt: expect.stringMatching(/^(domingo|segunda-feira|terça-feira|quarta-feira|quinta-feira|sexta-feira|sábado), \d{2}\/\d{2}\/\d{4}/),
      status: 'WAITING_APPROVAL',
      vehicle: { licensePlate: expect.any(String), make: 'Fiat', model: 'Uno' },
      services: [expect.any(String)],
      budget: { status: 'PENDING', total: 150, orderCount: 1, paymentStatus: null },
      history: ['RECEIVED', 'IN_DIAGNOSIS', 'WAITING_APPROVAL'].map((status) => ({ status, at: expect.any(String) })),
    })
  })

  it('lista as ordens em andamento antes das encerradas', async () => {
    const client = await createClient()
    const open = await openOrder(client, 'aberta')
    const cancelled = await openOrder(client, 'cancelada')
    await defineStatus(admin, cancelled, 'CANCELLED').expect(200)

    const { body } = await orders(client).expect(200)

    expect(body.map(({ id }) => id)).toEqual([open, cancelled])
    expect(body[0]).not.toHaveProperty('history')
  })

  it('reflete a decisão do orçamento', async () => {
    const client = await createClient()
    const orderId = await openOrder(client)
    await defineStatus(admin, orderId, 'WAITING_APPROVAL').expect(200)
    const { proposalId } = await prisma.service_Order.findUnique({ where: { id: orderId } })
    await decide(admin, proposalId, 'ACCEPTED').expect(200)

    const { body } = await orders(client, `/${orderId}`).expect(200)

    expect(body).toMatchObject({ status: 'IN_PROGRESS', budget: { status: 'ACCEPTED' } })
  })

  it('não mostra ordens de outro cliente nem ordens excluídas', async () => {
    const owner = await createClient()
    const intruder = await createClient()
    const orderId = await openOrder(owner)

    expect((await orders(intruder).expect(200)).body).toEqual([])
    await orders(intruder, `/${orderId}`).expect(404)
    await api.get('/assistant/tools/orders').set(owner.auth).expect(401)
    await api.delete(`/service-orders/${orderId}`).set(admin).expect(204)
    await orders(owner, `/${orderId}`).expect(404)
    expect((await orders(owner).expect(200)).body).toEqual([])
  })
})
