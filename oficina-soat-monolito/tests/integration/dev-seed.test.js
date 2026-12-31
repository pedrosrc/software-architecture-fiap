import { api, prisma, resetDatabase } from './support.js'
import { seedDevelopmentData } from '../../prisma/dev-seed/seed.js'
import { CLIENTS, DEV_PASSWORD } from '../../prisma/dev-seed/data.js'

const MODELS = [
  'user', 'client', 'mechanic', 'address', 'vehicle', 'service_Order', 'service_Order_Status_History', 'proposal',
  'payment', 'service', 'resource', 'inventory', 'stockTransaction', 'appointment', 'faq',
]

const countAll = async () =>
  Object.fromEntries(await Promise.all(MODELS.map(async (model) => [model, await prisma[model].count()])))

const login = (identifier) => api.post('/auth/login').send({ identifier, password: DEV_PASSWORD })

describe('seed de desenvolvimento', () => {
  let firstRun

  beforeAll(async () => {
    await resetDatabase()
    await seedDevelopmentData()
    firstRun = await countAll()
  }, 120000)

  afterAll(() => prisma.$disconnect())

  it('pode rodar de novo sem duplicar registros', async () => {
    await seedDevelopmentData()

    expect(await countAll()).toEqual(firstRun)
  }, 120000)

  it('cobre todas as etapas de ordem, orçamento e pagamento', async () => {
    const orders = await prisma.service_Order.findMany({ include: { status: { orderBy: { createdAt: 'asc' } } } })
    const distinct = (values) => [...new Set(values)].sort()

    expect(distinct(orders.map(({ status }) => status.at(-1).status))).toEqual(
      ['CANCELLED', 'DELIVERED', 'FINISHED', 'IN_DIAGNOSIS', 'IN_PROGRESS', 'RECEIVED', 'WAITING_APPROVAL']
    )
    expect(distinct((await prisma.proposal.findMany()).map(({ status }) => status))).toEqual(
      ['ACCEPTED', 'PENDING', 'REFUSED']
    )
    expect(distinct((await prisma.payment.findMany()).map(({ status }) => status))).toEqual(['APPROVED', 'PENDING'])
  })

  it('mantém os orçamentos coerentes com as ordens e o estoque sem saldo negativo', async () => {
    const proposals = await prisma.proposal.findMany({ include: { serviceOrders: { include: { vehicle: true } } } })

    for (const proposal of proposals) {
      expect(proposal.serviceOrders.every(({ vehicle }) => vehicle.clientId === proposal.clientId)).toBe(true)
    }
    expect(proposals.some(({ serviceOrders }) => serviceOrders.length > 1)).toBe(true)
    expect(await prisma.inventory.count({ where: { quantity: { lt: 0 } } })).toBe(0)
  })

  it('agenda atendimentos futuros em situações diferentes', async () => {
    const appointments = await prisma.appointment.findMany()

    expect(appointments.map(({ status }) => status).sort()).toEqual(['CANCELLED', 'CONFIRMED', 'REQUESTED'])
    expect(appointments.every(({ scheduledAt }) => scheduledAt > new Date())).toBe(true)
  })

  it('permite entrar com as credenciais documentadas', async () => {
    for (const client of CLIENTS) {
      const status = client.removed ? 403 : 200
      await login(client.email).expect(status)
      if (client.documentType !== 'CNPJ') await login(client.document).expect(status)
    }
    for (const email of ['admin@dev.oficina', 'marcos@dev.oficina', 'hugo@dev.oficina']) await login(email).expect(200)
  }, 60000)
})
