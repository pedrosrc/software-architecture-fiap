import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import nodemailer from 'nodemailer'
import { generatePaymentLink, getPaymentById } from '../../src/contexts/billing/payment/infra/gateways/mercadopago/mercadopago.gateway.js'
import {
  api, prisma, resetDatabase, createAdmin, createCatalog, openOrder, orderPayload,
  defineStatus, decide, stockOf, orderState, cpfFor
} from './support.js'

jest.mock('nodemailer', () => {
  const sendMail = jest.fn()
  return { createTransport: () => ({ sendMail }) }
})
jest.mock('../../src/contexts/billing/payment/infra/gateways/mercadopago/mercadopago.gateway.js', () => ({
  generatePaymentLink: jest.fn(),
  getPaymentById: jest.fn(),
}))

const bearer = (token) => ({ Authorization: `Bearer ${token}` })

let admin
let catalog
let orderId
let clientId
let vehicleId

beforeEach(async () => {
  await resetDatabase()
  generatePaymentLink.mockReset().mockResolvedValue({ paymentLink: 'https://pagamento.example.com/abc' })
  getPaymentById.mockReset()
  admin = await createAdmin()
  catalog = await createCatalog(admin, { stock: 50 })
  orderId = await openOrder(admin, catalog.serviceId)
  clientId = (await prisma.client.findFirstOrThrow()).id
  vehicleId = (await prisma.vehicle.findFirstOrThrow()).id
})

afterAll(() => prisma.$disconnect())

async function newOrder(extra = {}) {
  const response = await api
    .post('/service-orders')
    .set(admin)
    .send({ vehicleId, services: [catalog.serviceId], description: 'Outra OS', ...extra })
    .expect(201)
  return response.body.id
}

async function newProposal(serviceOrders) {
  const response = await api
    .post('/proposals')
    .set(admin)
    .send({ title: 'Orçamento', description: 'Serviços', clientId, serviceOrders })
    .expect(201)
  return response.body.id
}

const proposalById = (id) => prisma.proposal.findUniqueOrThrow({ where: { id }, include: { serviceOrders: true } })

const userByEmail = (email) => prisma.user.findUniqueOrThrow({ where: { email } })

async function customerToken() {
  const password = 'senha-do-cliente'
  await prisma.user.update({ where: { email: 'cliente1@example.com' }, data: { password: await bcrypt.hash(password, 4) } })
  const response = await api.post('/auth/login').send({ identifier: '52998224725', password }).expect(200)
  return bearer(response.body.access_token)
}

describe('escrita aninhada', () => {
  const escalation = { client: { update: { user: { update: { role: 'ADMIN' } } } } }

  it.each(['cliente', 'equipe'])('não eleva o perfil por /vehicles (%s)', async (who) => {
    const auth = who === 'cliente' ? await customerToken() : admin

    await api.patch(`/vehicles/${vehicleId}`).set(auth).send({ model: 'Uno', ...escalation })
    await api
      .post('/vehicles')
      .set(auth)
      .send({ make: 'VW', model: 'Gol', year: 2019, vin: 'V-ESC', licensePlate: 'ESC1A23', clientId, ...escalation })
      .expect(201)

    expect((await userByEmail('cliente1@example.com')).role).toBe('CLIENT')
  })

  it.each([
    ['patch', () => `/vehicles/${vehicleId}`, { make: { set: 'x' } }],
    ['patch', () => `/vehicles/${vehicleId}`, { clientId: { set: 'x' } }],
    ['patch', () => `/resources/${catalog.resourceId}`, { name: { set: 'x' } }],
    ['patch', () => `/services/${catalog.serviceId}`, { price: { increment: 1000 } }],
    ['patch', () => `/clients/${clientId}`, { phone: { set: 'x' } }],
    ['patch', () => `/service-orders/${orderId}`, { description: { set: 'x' } }],
  ])('rejeita valor não escalar em %s', async (verb, path, body) => {
    await api[verb](path()).set(admin).send(body).expect(400)
  })

  it('não altera o perfil por /resources nem /services', async () => {
    const body = { inventory: { update: { quantity: 999 } }, serviceResources: { deleteMany: {} } }

    await api.patch(`/resources/${catalog.resourceId}`).set(admin).send({ price: 12, ...body }).expect(200)
    await api.patch(`/services/${catalog.serviceId}`).set(admin).send({ price: 150, ...body }).expect(200)

    expect(await stockOf(catalog.resourceId)).toBe(50)
    expect(await prisma.serviceResources.count({ where: { serviceId: catalog.serviceId } })).toBe(1)
  })
})

describe('corpo ausente ou malformado', () => {
  const routes = () => [
    ['post', '/auth/login'], ['post', '/auth/register'], ['post', '/auth/refresh'],
    ['patch', `/users/${randomUUID()}`],
    ['post', '/clients'], ['patch', `/clients/${clientId}`], ['post', '/clients/findByDocument'],
    ['post', '/mechanics'], ['patch', `/mechanics/${randomUUID()}`],
    ['post', '/vehicles'], ['patch', `/vehicles/${vehicleId}`],
    ['post', '/resources'], ['patch', `/resources/${catalog.resourceId}`],
    ['post', '/services'], ['patch', `/services/${catalog.serviceId}`],
    ['post', '/stock-transactions'],
    ['post', '/service-orders'], ['post', '/service-orders/full'], ['patch', `/service-orders/${orderId}`],
    ['post', `/service-orders/${orderId}/setMechanic`], ['put', `/service-orders/${orderId}/defineStatus`],
    ['post', '/proposals'], ['patch', `/proposals/${randomUUID()}`], ['patch', `/proposals/${randomUUID()}/updateStatus`],
  ]

  it('responde 400 em todas as rotas de escrita sem corpo, com lista ou JSON inválido', async () => {
    const failures = []
    for (const [verb, path] of routes()) {
      const attempts = [
        api[verb](path).set(admin),
        api[verb](path).set(admin).set('Content-Type', 'application/json').send('[null]'),
        api[verb](path).set(admin).set('Content-Type', 'application/json').send('{'),
        api[verb](path).set(admin).set('Content-Type', 'text/plain').send('texto'),
      ]
      for (const [index, attempt] of attempts.entries()) {
        const { status } = await attempt
        if (status !== 400) failures.push(`${verb} ${path} tentativa ${index}: ${status}`)
      }
    }
    expect(failures).toEqual([])
  })

  it.each([
    ['/stock-transactions', { items: [null] }],
    ['/services', { name: 'n', description: 'd', price: 1, resources: [null] }],
    ['/service-orders/full', { client: {}, vehicle: {}, serviceIds: [null] }],
    ['/service-orders', { services: [null], vehicleId: 'v', description: 'd' }],
    ['/proposals', { title: 't', description: 'd', clientId: 'c', serviceOrders: [null] }],
    ['/clients', { user: null }],
    ['/mechanics', { user: null }],
  ])('responde 400 a itens nulos em %s', async (path, body) => {
    await api.post(path).set(admin).send(body).expect(400)
  })

  it('responde 400 a objetos vazios sem derrubar o processo', async () => {
    for (const path of ['/service-orders', '/services', '/stock-transactions', '/proposals', '/vehicles', '/clients']) {
      await api.post(path).set(admin).send({}).expect(400)
    }
    await api.patch(`/service-orders/${orderId}`).set(admin).send({}).expect(200)
    await api.get('/health/live').expect(200)
  })
})

describe('valor do orçamento', () => {
  it('cobra somente as ordens não canceladas', async () => {
    const second = await newOrder()
    const proposalId = await newProposal([orderId, second])
    expect((await proposalById(proposalId)).totalAmount).toBe(300)
    await decide(admin, proposalId, 'ACCEPTED').expect(200)

    await defineStatus(admin, second, 'CANCELLED').expect(200)
    await defineStatus(admin, orderId, 'FINISHED').expect(200)

    const proposal = await proposalById(proposalId)
    expect(proposal.totalAmount).toBe(150)
    await api.post(`/payments/proposals/${proposalId}/link`).set(admin).expect(200)
    expect(generatePaymentLink).toHaveBeenLastCalledWith(expect.objectContaining({ totalAmount: 150 }))
  })

  it('recalcula ao vincular, desvincular, mover, excluir e restaurar ordens', async () => {
    const second = await newOrder()
    const first = await newProposal([orderId])

    await api.patch(`/proposals/${first}`).set(admin).send({ serviceOrders: [orderId, second] }).expect(200)
    expect((await proposalById(first)).totalAmount).toBe(300)

    await api.delete(`/service-orders/${second}`).set(admin).expect(204)
    expect((await proposalById(first)).totalAmount).toBe(150)
    await api.patch(`/service-orders/${second}/restore`).set(admin).expect(200)
    expect((await proposalById(first)).totalAmount).toBe(300)

    const moved = await newProposal([second])
    expect((await proposalById(first)).totalAmount).toBe(150)
    expect((await proposalById(moved)).totalAmount).toBe(150)

    const response = await api.patch(`/proposals/${moved}`).set(admin).send({ serviceOrders: [orderId] }).expect(200)
    expect(response.body.totalAmount).toBe(150)
    expect((await proposalById(first)).totalAmount).toBe(0)
    expect((await orderState(second)).quotedAmount).toBeNull()
  })

  it('mantém o preço cotado e recota quando os serviços de uma ordem pendente mudam', async () => {
    const proposalId = await newProposal([orderId])
    await api.patch(`/services/${catalog.serviceId}`).set(admin).send({ price: 999 }).expect(200)
    const second = await newOrder({ createProposal: false })
    await api.patch(`/proposals/${proposalId}`).set(admin).send({ serviceOrders: [orderId, second] }).expect(200)
    expect((await proposalById(proposalId)).totalAmount).toBe(1149)

    const other = await createCatalog(admin, { stock: 5, price: 40 })
    await api.patch(`/service-orders/${orderId}`).set(admin).send({ services: [other.serviceId] }).expect(200)
    expect((await proposalById(proposalId)).totalAmount).toBe(1039)

    await decide(admin, proposalId, 'ACCEPTED').expect(200)
    await api.patch(`/service-orders/${second}`).set(admin).send({ services: [other.serviceId] }).expect(400)
  })

  it('cota a ordem criada com createProposal', async () => {
    const id = await newOrder({ createProposal: true })
    const { quotedAmount, proposalId } = await orderState(id)

    expect(quotedAmount).toBe(150)
    expect((await proposalById(proposalId)).totalAmount).toBe(150)
  })

  it.each([{ totalAmount: 1 }, { totalAmount: -5 }, { totalAmount: 'abc' }, { clientId: 'outro' }])(
    'responde 400 ao PATCH com %p',
    async (body) => {
      const proposalId = await newProposal([orderId])

      await api.patch(`/proposals/${proposalId}`).set(admin).send(body).expect(400)

      expect(await proposalById(proposalId)).toMatchObject({ totalAmount: 150, clientId })
    }
  )

  it('não altera orçamento decidido em PATCH concorrente com o aceite', async () => {
    for (let round = 0; round < 8; round++) {
      const first = await newOrder()
      const second = await newOrder()
      const proposalId = await newProposal([first])

      const [patch, accept] = await Promise.all([
        api.patch(`/proposals/${proposalId}`).set(admin).send({ serviceOrders: [first, second] }),
        decide(admin, proposalId, 'ACCEPTED'),
      ])

      expect(accept.status).toBe(200)
      expect([200, 400]).toContain(patch.status)
      const proposal = await proposalById(proposalId)
      expect(proposal.serviceOrders).toHaveLength(patch.status === 200 ? 2 : 1)
      expect(proposal.totalAmount).toBe(patch.status === 200 ? 300 : 150)
      for (const { id } of proposal.serviceOrders) {
        expect((await orderState(id)).current).toBe('IN_PROGRESS')
      }
    }
  })
})

describe('aceite do orçamento', () => {
  it.each(['IN_PROGRESS', 'FINISHED', 'DELIVERED'])('não permite %s sem orçamento aceito', async (status) => {
    await newProposal([orderId])

    const response = await defineStatus(admin, orderId, status).expect(400)

    expect(response.body.error).toContain('O orçamento desta ordem de serviço ainda não foi aceito.')
  })

  it('não gera link para orçamento pendente', async () => {
    const proposalId = await newProposal([orderId])
    await prisma.service_Order_Status_History.create({ data: { serviceOrderId: orderId, status: 'FINISHED' } })

    await api.post(`/payments/proposals/${proposalId}/link`).set(admin).expect(409)
    expect(generatePaymentLink).not.toHaveBeenCalled()
  })

  it('com ordem finalizada permite aceitar, mas não recusar', async () => {
    const proposalId = await newProposal([orderId])
    await prisma.service_Order_Status_History.create({ data: { serviceOrderId: orderId, status: 'FINISHED' } })

    await decide(admin, proposalId, 'REFUSED').expect(400)
    expect((await proposalById(proposalId)).status).toBe('PENDING')

    await decide(admin, proposalId, 'ACCEPTED').expect(200)
    expect((await orderState(orderId)).history).toEqual(['RECEIVED', 'FINISHED'])
    await api.post(`/payments/proposals/${proposalId}/link`).set(admin).expect(200)
    await defineStatus(admin, orderId, 'DELIVERED').expect(200)
  })

  it('não decide orçamento com todas as ordens canceladas', async () => {
    const proposalId = await newProposal([orderId])
    await defineStatus(admin, orderId, 'CANCELLED').expect(200)

    await decide(admin, proposalId, 'ACCEPTED').expect(400)
  })

  it('preserva o valor apresentado quando o orçamento é recusado', async () => {
    const proposalId = await newProposal([orderId])

    await decide(admin, proposalId, 'REFUSED').expect(200)

    expect((await proposalById(proposalId)).totalAmount).toBe(150)
  })
})

describe('webhook de pagamento', () => {
  let proposalId

  beforeEach(async () => {
    proposalId = await newProposal([orderId])
    await decide(admin, proposalId, 'ACCEPTED').expect(200)
    await defineStatus(admin, orderId, 'FINISHED').expect(200)
  })

  const gateway = (status, amount = 150) => ({ external_reference: proposalId, transaction_amount: amount, status })
  const notify = (id = '1') => api.post('/payments/callback').send({ type: 'payment', data: { id } })
  const payment = () => prisma.payment.findUnique({ where: { proposalId } })

  it.each(['pending', 'rejected', 'cancelled'])('não rebaixa APPROVED com resposta %s', async (status) => {
    getPaymentById.mockResolvedValue(gateway('approved'))
    await notify().expect(201)

    getPaymentById.mockResolvedValue(gateway(status))
    await notify().expect(201)

    expect((await payment()).status).toBe('APPROVED')
  })

  it('grava o estado consultado dentro do bloqueio quando a primeira leitura está atrasada', async () => {
    getPaymentById.mockResolvedValueOnce(gateway('pending')).mockResolvedValue(gateway('approved'))

    await notify().expect(201)

    expect((await payment()).status).toBe('APPROVED')
  })

  it('aceita o estorno do mesmo pagamento', async () => {
    getPaymentById.mockResolvedValue(gateway('approved'))
    await notify().expect(201)

    getPaymentById.mockResolvedValue(gateway('refunded'))
    await notify().expect(201)

    expect((await payment()).status).toBe('REJECTED')
  })

  it.each([1, 149.99, 151])('não aprova valor divergente %p', async (amount) => {
    getPaymentById.mockResolvedValue(gateway('approved', amount))

    await notify().expect(201)

    expect(await payment()).toMatchObject({ status: 'PENDING', amount })
  })

  it('responde 404 a pagamento inexistente no gateway', async () => {
    getPaymentById.mockRejectedValue(Object.assign(new Error('Payment not found'), { status: 404 }))

    await notify('999').expect(404)
  })

  it.each(['../../checkout/preferences/abc', 'abc'])('ignora o id %s sem consultar o gateway', async (id) => {
    await notify(id).expect(200)

    expect(getPaymentById).not.toHaveBeenCalled()
  })

  it('responde 503 sem MP_ACCESS_TOKEN', async () => {
    const token = process.env.MP_ACCESS_TOKEN
    delete process.env.MP_ACCESS_TOKEN
    try {
      await notify().expect(503)
    } finally {
      process.env.MP_ACCESS_TOKEN = token
    }
    expect(getPaymentById).not.toHaveBeenCalled()
  })
})

describe('usuários', () => {
  const account = { name: 'Pessoa Teste', password: 'senha-ficticia' }

  let registrations = 0
  const register = (email) =>
    api
      .post('/auth/register')
      .send({ ...account, email, role: 'CLIENT', document: cpfFor(++registrations), phone: '11987654321' })

  it('troca o e-mail, normaliza e recusa duplicidade', async () => {
    await register('a@example.com').expect(201)
    await register('b@example.com').expect(201)
    const { id } = await userByEmail('a@example.com')

    const changed = await api.patch(`/users/${id}`).set(admin).send({ email: '  Novo@Example.com ' }).expect(200)
    expect(changed.body.email).toBe('novo@example.com')
    await api.patch(`/users/${id}`).set(admin).send({ email: 'novo@example.com' }).expect(200)
    await api.patch(`/users/${id}`).set(admin).send({ email: 'B@example.com' }).expect(400)
    await api.patch(`/users/${id}`).set(admin).send({ email: 'invalido' }).expect(400)
    await api.patch(`/users/${id}`).set(admin).send({ status: 'OUTRO' }).expect(400)
  })

  it('normaliza o e-mail no registro, no login e no cadastro', async () => {
    await register(' Maiu@Example.com').expect(201)
    await register('maiu@example.com').expect(400)
    await api.post('/auth/login').send({ email: 'MAIU@example.com ', password: account.password }).expect(200)

    const payload = orderPayload([catalog.serviceId], { document: '11144477735', suffix: '2' })
    payload.client.user.email = 'MAIU@EXAMPLE.COM'
    await api.post('/service-orders/full').set(admin).send(payload).expect(400)
    await api
      .post('/mechanics')
      .set(admin)
      .send({ user: { ...account, email: ' Mec@Example.com' } })
      .expect(201)
    await userByEmail('mec@example.com')
  })

  it('responde 400 a senha que não é texto', async () => {
    await api.post('/auth/register').send({ ...account, email: 'n@example.com', password: 12345678, role: 'CLIENT' }).expect(400)
    await api.post('/auth/login').send({ email: 'n@example.com', password: 12345678 }).expect(400)
    await api.post('/auth/login').send({ email: { contains: 'admin' }, password: 'x' }).expect(400)
  })

  it('usa a mesma mensagem para e-mail ou senha errados', async () => {
    const wrongEmail = await api.post('/auth/login').send({ email: 'x@example.com', password: 'qualquer' }).expect(401)
    const wrongPassword = await api.post('/auth/login').send({ email: 'admin@example.com', password: 'qualquer' }).expect(401)

    expect(wrongEmail.body).toEqual(wrongPassword.body)
  })

  it('não responde 500 a refresh concorrente e usa o token uma única vez', async () => {
    for (let round = 0; round < 5; round++) {
      const registered = await register(`r${round}@example.com`).expect(201)
      const body = { refresh_token: registered.body.refresh_token }

      const responses = await Promise.all([1, 2, 3, 4].map(() => api.post('/auth/refresh').send(body)))

      const statuses = responses.map(({ status }) => status)
      expect(statuses.filter((status) => status === 201)).toHaveLength(1)
      expect(statuses.filter((status) => status === 400)).toHaveLength(3)
    }
  })

  it('não responde 500 a logins concorrentes', async () => {
    await register('l@example.com').expect(201)

    const responses = await Promise.all(
      [1, 2, 3, 4].map(() => api.post('/auth/login').send({ email: 'l@example.com', password: account.password }))
    )

    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200])
  })

  it('não mistura erros entre requisições sucessivas e concorrentes', async () => {
    const { id } = await userByEmail('admin@example.com')

    await api.get(`/users/${randomUUID()}`).set(admin).expect(400)
    const afterFailure = await api.patch(`/users/${id}`).set(admin).send({ email: 'invalido' }).expect(400)
    expect(afterFailure.body.errors ?? afterFailure.body.error).not.toEqual(expect.arrayContaining(['Usuário não encontrado']))
    await api.get(`/users/${id}`).set(admin).expect(200)

    const responses = await Promise.all([
      api.get(`/users/${randomUUID()}`).set(admin),
      api.patch(`/users/${id}`).set(admin).send({ name: 'x' }),
      api.get(`/users/${randomUUID()}`).set(admin),
    ])
    expect(responses[0].body).toEqual(responses[2].body)
    expect(JSON.stringify(responses[1].body)).not.toContain('não encontrado')
  })

  it('altera o endereço completo do cliente', async () => {
    const { client } = orderPayload([], { document: '111.444.777-35', suffix: '9' })
    const created = await api.post('/clients').set(admin).send(client).expect(201)
    const address = { number: '45', complement: 'Fundos', neighborhood: 'Lapa' }

    await api.patch(`/clients/${created.body.id}`).set(admin).send({ address }).expect(200)

    const { body } = await api.get(`/clients/${created.body.id}`).set(admin).expect(200)
    expect(body.address).toMatchObject({ ...address, street: client.address.street })
  })

  it('não deixa o CLIENT alterar o documento usado no login por CPF', async () => {
    const auth = await customerToken()

    for (const body of [{ document: '11144477735' }, { documentType: 'CNPJ' }, { document: '52998224725', phone: '1' }]) {
      const response = await api.patch(`/clients/${clientId}`).set(auth).send(body).expect(400)
      expect(response.body.error).toContain('Documento e tipo de documento só podem ser alterados por um administrador')
    }
    expect((await prisma.client.findUniqueOrThrow({ where: { id: clientId } })).document).toBe('52998224725')

    await api.patch(`/clients/${clientId}`).set(admin).send({ document: '11144477735', documentType: 'CPF' }).expect(200)
  })
})

describe('catálogo, estoque, veículos e ordens', () => {
  it('permite PATCH com o próprio nome e recusa o de outro registro', async () => {
    const other = await createCatalog(admin, { stock: 1 })
    const resource = await prisma.resource.findUniqueOrThrow({ where: { id: catalog.resourceId } })
    const service = await prisma.service.findUniqueOrThrow({ where: { id: catalog.serviceId } })

    await api.patch(`/resources/${resource.id}`).set(admin).send({ name: resource.name, price: 11 }).expect(200)
    await api.patch(`/services/${service.id}`).set(admin).send({ name: service.name, price: 150 }).expect(200)
    await api.patch(`/resources/${other.resourceId}`).set(admin).send({ name: resource.name }).expect(400)
    await api.patch(`/services/${other.serviceId}`).set(admin).send({ name: service.name }).expect(400)
  })

  it('aceita resources no PATCH no formato do POST', async () => {
    const other = await createCatalog(admin, { stock: 1 })
    const linked = () => prisma.serviceResources.findMany({ where: { serviceId: catalog.serviceId } })
    const patch = (resources) => api.patch(`/services/${catalog.serviceId}`).set(admin).send({ resources })

    await patch([{ resourceId: catalog.resourceId, quantity: 7 }, { resourceId: other.resourceId, quantity: 3 }]).expect(200)
    expect((await linked()).map(({ quantity }) => quantity).sort()).toEqual([3, 7])

    await patch([{ resourceId: other.resourceId, quantity: 4 }]).expect(200)
    expect(await linked()).toEqual([expect.objectContaining({ resourceId: other.resourceId, quantity: 4 })])

    await patch([{ resourceId: other.resourceId, quantity: 1.5 }]).expect(400)
    await patch([{ resourceId: other.resourceId }]).expect(400)
  })

  it('não cria serviço órfão com quantidade fracionada e recusa insumo repetido', async () => {
    const body = { name: 'Órfão', description: 'd', price: 1 }
    const item = { resourceId: catalog.resourceId, quantity: 1 }

    await api.post('/services').set(admin).send({ ...body, resources: [{ ...item, quantity: 1.5 }] }).expect(400)
    await api.post('/services').set(admin).send({ ...body, resources: [item, item] }).expect(400)

    expect(await prisma.service.count({ where: { name: 'Órfão' } })).toBe(0)
  })

  it.each([1.5, 0, -1, '2'])('recusa quantidade de estoque %p', async (quantity) => {
    await api
      .post('/stock-transactions')
      .set(admin)
      .send({ items: [{ resourceId: catalog.resourceId, quantity, type: 'IN' }] })
      .expect(400)
  })

  it('normaliza a placa antes de gravar e comparar', async () => {
    const create = (licensePlate) => api
      .post('/vehicles')
      .set(admin)
      .send({ make: 'VW', model: 'Gol', year: 2019, vin: randomUUID(), licensePlate, clientId })

    const created = await create('qwe-1234').expect(201)

    expect(created.body.licensePlate).toBe('QWE1234')
    await create('QWE1234').expect(400)
    await create('qwe 1234').expect(400)
    await api.patch(`/vehicles/${created.body.id}`).set(admin).send({ licensePlate: 'qwe-1234' }).expect(200)
  })

  it('trata createProposal false e recusa serviço repetido', async () => {
    const id = await newOrder({ createProposal: false })

    expect((await orderState(id)).proposalId).toBeNull()
    const repeated = [catalog.serviceId, catalog.serviceId]
    await api.post('/service-orders').set(admin).send({ vehicleId, services: repeated, description: 'd' }).expect(400)
    await api.patch(`/service-orders/${id}`).set(admin).send({ services: repeated }).expect(400)
    const payload = orderPayload(repeated, { document: '11144477735', suffix: '2' })
    await api.post('/service-orders/full').set(admin).send(payload).expect(400)
    expect(await prisma.client.count()).toBe(1)
  })

  it('não abre ordem com veículo ou serviço excluído', async () => {
    const order = () => api
      .post('/service-orders')
      .set(admin)
      .send({ vehicleId, services: [catalog.serviceId], description: 'd' })

    await api.delete(`/services/${catalog.serviceId}`).set(admin).expect(204)
    await order().expect(400)
    await api.patch(`/services/${catalog.serviceId}/restore`).set(admin).expect(200)
    await defineStatus(admin, orderId, 'CANCELLED').expect(200)
    await api.delete(`/vehicles/${vehicleId}`).set(admin).expect(204)
    await order().expect(400)
  })

  it('não lista ordens excluídas', async () => {
    const id = await newOrder()
    await api.delete(`/service-orders/${id}`).set(admin).expect(204)

    for (const path of ['/service-orders', '/service-orders?includeFinished=true', `/service-orders/client/${clientId}`]) {
      const response = await api.get(path).set(admin).expect(200)
      expect(response.body.map((order) => order.id)).toEqual([orderId])
    }
  })
})
