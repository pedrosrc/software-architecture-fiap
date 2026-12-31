import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import bcrypt from 'bcryptjs'

jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: jest.fn() }) }))
jest.mock('../../src/contexts/billing/payment/infra/gateways/mercadopago/mercadopago.gateway.js', () => ({
  generatePaymentLink: jest.fn(async () => ({ paymentLink: 'https://pagamento.example.com/abc' })),
  getPaymentById: jest.fn(),
}))

const LEGACY_DATABASE = 'legacy_upgrade_test'
const mainUrl = process.env.DATABASE_URL
const legacyUrl = new URL(mainUrl)
legacyUrl.pathname = `/${LEGACY_DATABASE}`
process.env.DATABASE_URL = legacyUrl.toString()

const { api, prisma, createAdmin, decide, defineStatus } = require('./support.js')

const psql = (url, sql) =>
  execFileSync('npx', ['prisma', 'db', 'execute', '--url', url, '--stdin'], { input: sql, stdio: ['pipe', 'pipe', 'pipe'] })

const migrationsDirectory = join(__dirname, '../../prisma/migrations')
const migrations = readdirSync(migrationsDirectory, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
const consolidation = migrations.findIndex((name) => name.endsWith('_consolidate_billing_and_stock_reservation'))

const migrate = (name) =>
  psql(process.env.DATABASE_URL, readFileSync(join(migrationsDirectory, name, 'migration.sql'), 'utf8'))

const USERS = [
  ['ana', ' Ana@X.com\t', 'senha-ana'],
  ['bia', 'bia@x.com', 'senha-bia-1'],
  ['bia-upper', 'Bia@X.com', 'senha-bia-2'],
  ['caio', 'Caio@x.com', 'senha-caio-1'],
  ['caio-upper', 'CAIO@x.com', 'senha-caio-2'],
  ['dono', 'dono@x.com\n', 'senha-dono'],
]

const literal = (value) => `E'${value.replaceAll('\t', '\\t').replaceAll('\n', '\\n')}'`

async function seedLegacyData() {
  const users = await Promise.all(USERS.map(async ([id, email, password]) =>
    `('${id}', ${literal(email)}, '${id}', '${await bcrypt.hash(password, 4)}', now())`))
  psql(process.env.DATABASE_URL, `
    INSERT INTO "User" ("id", "email", "name", "password", "updatedAt") VALUES ${users.join(', ')};
    INSERT INTO "Address" ("id", "street", "number", "neighborhood", "city", "state", "zipCode", "country", "updatedAt")
      VALUES ('address', 'Rua', '1', 'Centro', 'Cidade', 'SP', '00000-000', 'BR', now());
    INSERT INTO "Client" ("id", "phone", "addressId", "document", "userId", "updatedAt")
      VALUES ('client', '11999999999', 'address', '52998224725', 'dono', now());
    INSERT INTO "Vehicle" ("id", "make", "model", "year", "vin", "licensePlate", "clientId", "updatedAt")
      VALUES ('vehicle', 'VW', 'Gol', 2020, 'VIN1', 'abc-1234', 'client', now()),
             ('vehicle-2', 'VW', 'Gol', 2020, 'VIN2', 'def-5678', 'client', now()),
             ('vehicle-3', 'VW', 'Gol', 2020, 'VIN3', 'DEF5678', 'client', now());
    INSERT INTO "Service" ("id", "name", "description", "price", "updatedAt")
      VALUES ('service', 'Revisão', 'Revisão', 150, now());
    INSERT INTO "Proposal" ("id", "title", "description", "totalAmount", "clientId", "updatedAt")
      VALUES ('proposal', 'Orçamento', 'Orçamento', 150, 'client', now());
    INSERT INTO "Service_Order" ("id", "description", "proposalId", "vehicleId", "updatedAt")
      VALUES ('order', 'OS antiga', 'proposal', 'vehicle', now());
    INSERT INTO "Service_ServiceOrder" ("serviceId", "serviceOrderId") VALUES ('service', 'order');
    INSERT INTO "Service_Order_Status_History" ("id", "status", "serviceOrderId")
      VALUES ('history', 'FINISHED', 'order');
  `)
}

const login = (email, password) => api.post('/auth/login').send({ email, password })

describe('migration sobre um banco anterior à consolidação', () => {
  let admin

  beforeAll(async () => {
    psql(mainUrl, `DROP DATABASE IF EXISTS ${LEGACY_DATABASE} WITH (FORCE)`)
    psql(mainUrl, `CREATE DATABASE ${LEGACY_DATABASE}`)
    migrations.slice(0, consolidation).forEach(migrate)
    await seedLegacyData()
    migrations.slice(consolidation).forEach(migrate)
    admin = await createAdmin()
  }, 180000)

  afterAll(async () => {
    await prisma.$disconnect()
    psql(mainUrl, `DROP DATABASE IF EXISTS ${LEGACY_DATABASE} WITH (FORCE)`)
    process.env.DATABASE_URL = mainUrl
  })

  const emailOf = async (id) => (await prisma.user.findUniqueOrThrow({ where: { id } })).email

  it('remove tab e quebra de linha e mantém as duplicatas', async () => {
    expect(await emailOf('ana')).toBe('ana@x.com')
    expect(await emailOf('dono')).toBe('dono@x.com')
    expect(await emailOf('bia-upper')).toBe('Bia@X.com')
    expect(await emailOf('caio')).toBe('Caio@x.com')
    const plates = await prisma.vehicle.findMany({ orderBy: { id: 'asc' } })
    expect(plates.map(({ licensePlate }) => licensePlate)).toEqual(['ABC1234', 'def-5678', 'DEF5678'])
  })

  it.each([
    ['Ana@X.com', 'senha-ana', 'ana'],
    ['bia@x.com', 'senha-bia-1', 'bia'],
    ['Bia@X.com', 'senha-bia-2', 'bia-upper'],
    ['BIA@x.com', 'senha-bia-1', 'bia'],
    ['Caio@x.com', 'senha-caio-1', 'caio'],
    ['CAIO@x.com', 'senha-caio-2', 'caio-upper'],
  ])('entra com %s na própria conta', async (email, password, id) => {
    const response = await login(email, password).expect(200)

    const payload = JSON.parse(Buffer.from(response.body.access_token.split('.')[1], 'base64url'))
    expect(payload.id).toBe(id)
  })

  it.each([
    ['bia@x.com', 'senha-bia-2'],
    ['Bia@X.com', 'senha-bia-1'],
    ['caio@x.com', 'senha-caio-1'],
  ])('não entra em outra conta com %s', async (email, password) => {
    const response = await login(email, password).expect(401)

    expect(response.body.access_token).toBeUndefined()
  })

  it.each(['cAio@x.com', 'BIA@X.COM', 'ana@x.com'])('não cria outra conta para %s', async (email) => {
    await api.post('/auth/register').send({ email, name: 'Nova Conta', password: 'senha-nova', role: 'CLIENT', document: '11144477735', phone: '11987654321' }).expect(400)
  })

  it('cota a OS antiga e permite aceitar o orçamento da OS finalizada, sem recusar', async () => {
    expect((await prisma.service_Order.findUniqueOrThrow({ where: { id: 'order' } })).quotedAmount).toBe(150)
    expect((await prisma.proposal.findUniqueOrThrow({ where: { id: 'proposal' } })).status).toBe('PENDING')

    await decide(admin, 'proposal', 'REFUSED').expect(400)
    await decide(admin, 'proposal', 'ACCEPTED').expect(200)

    await api.post('/payments/proposals/proposal/link').set(admin).expect(200)
    await defineStatus(admin, 'order', 'DELIVERED').expect(200)
  })
})
