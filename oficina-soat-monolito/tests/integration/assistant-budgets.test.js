import { api, createAdmin, createCatalog, cpfFor, defineStatus, prisma, resetDatabase, stockOf } from './support.js'
import { generateToken } from '../../src/shared/auth/jwt.service.js'

let admin
let catalog
let seed = 0

async function createClient() {
  seed += 1
  const email = `orcamento${seed}@example.com`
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

async function quotedOrder(client) {
  const order = await api
    .post('/service-orders')
    .set(admin)
    .send({ vehicleId: client.vehicleId, services: [catalog.serviceId], description: 'Barulho no freio' })
    .expect(201)
  await defineStatus(admin, order.body.id, 'IN_DIAGNOSIS').expect(200)
  await defineStatus(admin, order.body.id, 'WAITING_APPROVAL').expect(200)
  const { proposalId } = await prisma.service_Order.findUnique({ where: { id: order.body.id } })
  return { orderId: order.body.id, budgetId: proposalId }
}

const budgets = (client) => api.get('/assistant/tools/budgets').set(client.assistant)
const propose = (client, budgetId, path = 'approval', body = {}) =>
  api.post(`/assistant/tools/budgets/${budgetId}/${path}`).set(client.assistant).send(body)
const confirm = (client, action) => api.post(`/assistant/actions/${action.id}/confirm`).set(client.auth)

const budgetStatus = async (id) => (await prisma.proposal.findUnique({ where: { id } })).status
const orderHistory = (serviceOrderId) =>
  prisma.service_Order_Status_History.findMany({ where: { serviceOrderId }, orderBy: { createdAt: 'asc' } })

beforeEach(async () => {
  await resetDatabase()
  admin = await createAdmin()
  catalog = await createCatalog(admin, { stock: 10 })
})

afterAll(() => prisma.$disconnect())

describe('decisão de orçamento pelo assistente', () => {
  it('mostra os detalhes e aprova somente depois do clique, uma única vez', async () => {
    const client = await createClient()
    const { orderId, budgetId } = await quotedOrder(client)

    expect((await budgets(client).expect(200)).body).toEqual([
      expect.objectContaining({ id: budgetId, status: 'PENDING', total: 150, awaitingDecision: true }),
    ])
    const action = (await propose(client, budgetId).expect(201)).body
    expect(action.summary).toMatch(/^Aprovar o orçamento de R\$ 150,00, autorizando .+ no Fiat Uno \(ABC1D/)
    expect(await budgetStatus(budgetId)).toBe('PENDING')

    const answers = await Promise.all([confirm(client, action), confirm(client, action)])

    expect(answers.map(({ status }) => status)).toEqual([200, 200])
    expect(await budgetStatus(budgetId)).toBe('ACCEPTED')
    const history = await orderHistory(orderId)
    expect(history.filter(({ status }) => status === 'IN_PROGRESS')).toEqual([
      expect.objectContaining({ observation: 'Orçamento aprovado pelo cliente no assistente' }),
    ])
  })

  it('recusa o orçamento, cancela a ordem e devolve o estoque', async () => {
    const client = await createClient()
    const { orderId, budgetId } = await quotedOrder(client)
    expect(await stockOf(catalog.resourceId)).toBe(8)
    const action = (await propose(client, budgetId, 'refusal', { reason: 'Vou esperar' }).expect(201)).body

    await confirm(client, action).expect(200)

    expect(await budgetStatus(budgetId)).toBe('REFUSED')
    expect((await orderHistory(orderId)).at(-1)).toMatchObject({
      status: 'CANCELLED',
      observation: 'Orçamento recusado pelo cliente no assistente: Vou esperar',
    })
    expect(await stockOf(catalog.resourceId)).toBe(10)
  })

  it('não alcança orçamento de outro cliente', async () => {
    const owner = await createClient()
    const intruder = await createClient()
    const { budgetId } = await quotedOrder(owner)
    const action = (await propose(owner, budgetId).expect(201)).body

    expect((await budgets(intruder).expect(200)).body).toEqual([])
    await propose(intruder, budgetId).expect(404)
    await propose(intruder, budgetId, 'refusal').expect(404)
    await confirm(intruder, action).expect(404)
    await api.patch(`/proposals/${budgetId}/updateStatus`).set(owner.auth).send({ status: 'ACCEPTED' }).expect(403)
    expect(await budgetStatus(budgetId)).toBe('PENDING')
  })

  it('mantém só a última decisão pedida aguardando o clique', async () => {
    const client = await createClient()
    const { budgetId } = await quotedOrder(client)
    const refusal = (await propose(client, budgetId, 'refusal').expect(201)).body
    const approval = (await propose(client, budgetId).expect(201)).body

    await confirm(client, refusal).expect(409)

    const pending = await prisma.assistantAction.findMany({ where: { status: 'PENDING' } })
    expect(pending.map(({ id }) => id)).toEqual([approval.id])
    expect(await budgetStatus(budgetId)).toBe('PENDING')
  })

  it('não decide o que já foi decidido ou não está aguardando aprovação', async () => {
    const client = await createClient()
    const { orderId, budgetId } = await quotedOrder(client)
    const approval = (await propose(client, budgetId).expect(201)).body
    await confirm(client, approval).expect(200)

    await propose(client, budgetId, 'refusal').expect(409)
    await propose(client, budgetId).expect(409)
    expect(await budgetStatus(budgetId)).toBe('ACCEPTED')
    expect((await orderHistory(orderId)).at(-1).status).toBe('IN_PROGRESS')
  })

  it('espera todas as ordens do orçamento chegarem à aprovação', async () => {
    const client = await createClient()
    const { budgetId } = await quotedOrder(client)
    const pending = await api
      .post('/service-orders')
      .set(admin)
      .send({ vehicleId: client.vehicleId, services: [catalog.serviceId], description: 'Outra' })
      .expect(201)
    const current = await prisma.service_Order.findMany({ where: { proposalId: budgetId }, select: { id: true } })
    await api
      .patch(`/proposals/${budgetId}`)
      .set(admin)
      .send({ serviceOrders: [...current.map(({ id }) => id), pending.body.id] })
      .expect(200)

    await propose(client, budgetId).expect(409)
    expect((await budgets(client).expect(200)).body[0]).toMatchObject({ total: 300, awaitingDecision: false })
  })

  it('recusa a confirmação quando o orçamento muda depois de apresentado', async () => {
    const client = await createClient()
    const { budgetId } = await quotedOrder(client)
    const action = (await propose(client, budgetId).expect(201)).body
    await prisma.proposal.update({ where: { id: budgetId }, data: { totalAmount: 900 } })

    const refused = await confirm(client, action).expect(409)

    expect(refused.body.error[0]).toContain('mudou')
    expect(await budgetStatus(budgetId)).toBe('PENDING')
    expect(await prisma.assistantAction.findUnique({ where: { id: action.id } })).toMatchObject({ status: 'FAILED' })
    const renewed = (await propose(client, budgetId).expect(201)).body
    expect(renewed.id).not.toBe(action.id)
    await confirm(client, renewed).expect(200)
  })
})
