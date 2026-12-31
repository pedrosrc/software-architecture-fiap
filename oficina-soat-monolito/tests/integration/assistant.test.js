import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { api, createAdmin, createCatalog, cpfFor, prisma, resetDatabase } from './support.js'

const AGENT_KEY = 'chave-do-agente'

let agent
let behave
let received

function startFakeAgent() {
  agent = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', async () => {
      received = { url: req.url, key: req.headers['x-internal-api-key'], body: JSON.parse(body) }
      const { status = 200, reply = 'Olá' } = (await behave(received.body)) ?? {}
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify({ reply }))
    })
  })
  return new Promise((resolve) => agent.listen(0, '127.0.0.1', resolve))
}

const bearer = (token) => ({ Authorization: `Bearer ${token}` })

function nextWeekdayAt(hour) {
  const date = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
  while ([0, 6].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() + 1)
  return `${date.toISOString().slice(0, 10)}T${String(hour).padStart(2, '0')}:00:00-03:00`
}

let admin
let serviceId
let seed = 0

async function createClient() {
  seed += 1
  const email = `cliente${seed}@example.com`
  const password = randomUUID()
  await api
    .post('/auth/register')
    .send({ email, password, name: 'Ana', role: 'CLIENT', phone: '11987654321', document: cpfFor(seed) })
    .expect(201)
  const login = await api.post('/auth/login').send({ email, password }).expect(200)
  const auth = bearer(login.body.access_token)
  const vehicle = await api
    .post('/vehicles')
    .set(auth)
    .send({ make: 'Fiat', model: 'Uno', year: 2015, vin: `9BWZZZ377VT0042${50 + seed}`, licensePlate: `ABC1D${10 + seed}` })
    .expect(201)
  const appointment = await api
    .post('/appointments')
    .set(auth)
    .send({ vehicleId: vehicle.body.id, serviceIds: [serviceId], scheduledAt: nextWeekdayAt(8 + (seed % 10)) })
    .expect(201)
  return { auth, appointmentId: appointment.body.id, plate: vehicle.body.licensePlate }
}

const chat = (client, body = { message: 'oi' }) => api.post('/assistant/chat').set(client.auth).send(body)

async function delegationFor(client) {
  await chat(client).expect(200)
  return bearer(received.body.delegation_token)
}

async function proposeThroughAgent(client, appointmentId = client.appointmentId) {
  behave = async ({ delegation_token: token }) => {
    await api.post(`/assistant/tools/appointments/${appointmentId}/cancellation`).set(bearer(token)).send({})
  }
  const response = await chat(client, { message: 'cancele meu horário' }).expect(200)
  behave = () => ({})
  return response.body
}

const statusOf = async (id) => (await prisma.appointment.findUnique({ where: { id } })).status

beforeAll(async () => {
  await startFakeAgent()
  process.env.AI_AGENT_URL = `http://127.0.0.1:${agent.address().port}`
})

beforeEach(async () => {
  await resetDatabase()
  process.env.AI_AGENT_API_KEY = AGENT_KEY
  behave = () => ({})
  received = undefined
  admin = await createAdmin()
  serviceId = (await createCatalog(admin, { stock: 10 })).serviceId
})

afterAll(async () => {
  delete process.env.AI_AGENT_URL
  delete process.env.AI_AGENT_API_KEY
  await new Promise((resolve) => agent.close(resolve))
  await prisma.$disconnect()
})

describe('canal do assistente', () => {
  it('entrega ao agente a identidade da sessão, ignorando a que vier no corpo', async () => {
    const client = await createClient()

    const response = await chat(client, { message: ' Quando é meu horário? ', user_id: 'outro' }).expect(200)

    const me = await prisma.user.findFirst({ where: { role: 'CLIENT' } })
    expect(received).toMatchObject({
      url: '/api/chat',
      key: AGENT_KEY,
      body: { user_id: me.id, session_id: response.body.conversationId, message: 'Quando é meu horário?' },
    })
    expect(response.body).toMatchObject({ reply: 'Olá', actions: [] })
  })

  it('atende somente clientes autenticados', async () => {
    await api.post('/assistant/chat').send({ message: 'oi' }).expect(401)
    await api.post('/assistant/chat').set(admin).send({ message: 'oi' }).expect(403)
  })

  it('separa o token delegado do token de acesso', async () => {
    const client = await createClient()
    const delegated = await delegationFor(client)

    await api.get('/appointments').set(delegated).expect(401)
    await api.post('/assistant/chat').set(delegated).send({ message: 'oi' }).expect(401)
    await api.get('/assistant/tools/appointments').set(client.auth).expect(401)
  })

  it('mostra ao assistente apenas os agendamentos do próprio cliente', async () => {
    const owner = await createClient()
    await createClient()

    const response = await api.get('/assistant/tools/appointments').set(await delegationFor(owner)).expect(200)

    expect(response.body).toEqual([
      expect.objectContaining({ id: owner.appointmentId, vehicle: expect.objectContaining({ licensePlate: owner.plate }) }),
    ])
  })

  it('só cancela depois da confirmação do cliente e não repete a execução', async () => {
    const client = await createClient()
    const { actions, conversationId } = await proposeThroughAgent(client)

    expect(actions).toEqual([expect.objectContaining({ type: 'CANCEL_APPOINTMENT', status: 'PENDING' })])
    expect(actions[0].summary).toContain(client.plate)
    expect(await statusOf(client.appointmentId)).toBe('REQUESTED')
    await api.post(`/assistant/actions/${actions[0].id}/confirm`).set(await delegationFor(client)).expect(401)

    const answers = await Promise.all(
      [1, 2, 3].map(() => api.post(`/assistant/actions/${actions[0].id}/confirm`).set(client.auth))
    )

    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200])
    expect(await statusOf(client.appointmentId)).toBe('CANCELLED')
    const [stored] = await prisma.assistantAction.findMany()
    expect(stored).toMatchObject({ conversationId, status: 'EXECUTED', decidedAt: expect.any(Date) })
  })

  it('não duplica a proposta repetida', async () => {
    const client = await createClient()
    const { conversationId } = await proposeThroughAgent(client)
    behave = async ({ delegation_token: token }) => {
      await api.post(`/assistant/tools/appointments/${client.appointmentId}/cancellation`).set(bearer(token)).send({})
    }

    const response = await chat(client, { message: 'cancele', conversationId }).expect(200)

    expect(response.body.actions).toHaveLength(1)
    expect(await prisma.assistantAction.count()).toBe(1)
  })

  it('impede agir sobre dados de outro cliente', async () => {
    const owner = await createClient()
    const intruder = await createClient()
    const { actions } = await proposeThroughAgent(owner)

    await api
      .post(`/assistant/tools/appointments/${owner.appointmentId}/cancellation`)
      .set(await delegationFor(intruder))
      .send({})
      .expect(404)
    await api.post(`/assistant/actions/${actions[0].id}/confirm`).set(intruder.auth).expect(404)
    await api.post(`/assistant/actions/${actions[0].id}/discard`).set(intruder.auth).expect(404)
    expect(await statusOf(owner.appointmentId)).toBe('REQUESTED')
  })

  it('não executa o que foi descartado ou expirou', async () => {
    const client = await createClient()
    const [discarded] = (await proposeThroughAgent(client)).actions

    await api.post(`/assistant/actions/${discarded.id}/discard`).set(client.auth).expect(200)
    await api.post(`/assistant/actions/${discarded.id}/discard`).set(client.auth).expect(200)
    await api.post(`/assistant/actions/${discarded.id}/confirm`).set(client.auth).expect(409)

    const [expired] = (await proposeThroughAgent(client)).actions
    await prisma.assistantAction.update({ where: { id: expired.id }, data: { expiresAt: new Date(Date.now() - 1000) } })

    await api.post(`/assistant/actions/${expired.id}/confirm`).set(client.auth).expect(410)
    expect(await statusOf(client.appointmentId)).toBe('REQUESTED')
  })

  it('registra a falha quando a ação deixou de ser possível', async () => {
    const client = await createClient()
    const [action] = (await proposeThroughAgent(client)).actions
    await api.patch(`/appointments/${client.appointmentId}/cancel`).set(client.auth).send({}).expect(200)

    await api.post(`/assistant/actions/${action.id}/confirm`).set(client.auth).expect(409)

    expect(await prisma.assistantAction.findUnique({ where: { id: action.id } })).toMatchObject({
      status: 'FAILED',
      failure: expect.any(String),
    })
  })

  it('valida a mensagem e limita a frequência', async () => {
    const client = await createClient()

    await chat(client, { message: '   ' }).expect(400)
    await chat(client, { message: 'a'.repeat(1001) }).expect(400)
    await chat(client, { message: 'oi', conversationId: 'x' }).expect(400)
    for (let sent = 0; sent < 15; sent++) await chat(client).expect(200)

    const blocked = await chat(client).expect(429)
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0)
  })

  it('responde 503 quando o agente falha ou não está configurado', async () => {
    const client = await createClient()
    behave = () => ({ status: 500 })
    await chat(client).expect(503)

    delete process.env.AI_AGENT_API_KEY
    received = undefined
    await chat(client).expect(503)
    expect(received).toBeUndefined()
  })

})
