import request from 'supertest'
import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { createApp } from '../../app.js'
import { registerListeners } from '../../bootstrap.js'
import prisma from '../../src/shared/database/prisma.js'

registerListeners()

export const app = createApp()
export const api = request(app)
export { prisma }

export async function resetDatabase() {
  const tables = await prisma.$queryRaw`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
  const names = tables.map(({ tablename }) => `"${tablename}"`).join(', ')
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${names} CASCADE`)
}

export async function waitFor(assertion, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      return await assertion()
    } catch (error) {
      if (Date.now() > deadline) throw error
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
  }
}

export async function createAdmin() {
  const password = randomUUID()
  await prisma.user.create({
    data: { email: 'admin@example.com', name: 'Admin', role: 'ADMIN', password: await bcrypt.hash(password, 4) },
  })
  const response = await api.post('/auth/login').send({ email: 'admin@example.com', password }).expect(200)
  return { Authorization: `Bearer ${response.body.access_token}` }
}

export function cpfFor(seed) {
  const digits = String(100000000 + seed).split('').map(Number)
  while (digits.length < 11) {
    const sum = digits.reduce((total, digit, index) => total + digit * (digits.length + 1 - index), 0)
    digits.push(((sum * 10) % 11) % 10)
  }
  return digits.join('')
}

export async function createAccountWithoutClient(email = `${randomUUID()}@example.com`) {
  const password = randomUUID()
  await prisma.user.create({
    data: { email, name: 'Sem Cadastro', role: 'CLIENT', password: await bcrypt.hash(password, 4) },
  })
  const response = await api.post('/auth/login').send({ email, password }).expect(200)
  return { email, password, auth: { Authorization: `Bearer ${response.body.access_token}` } }
}

export async function createCatalog(auth, { stock, quantityPerService = 2, price = 150 }) {
  const resource = await api
    .post('/resources')
    .set(auth)
    .send({ name: `Filtro ${randomUUID()}`, description: 'Filtro de óleo', price: 10 })
    .expect(201)
  if (stock > 0) {
    await api
      .post('/stock-transactions')
      .set(auth)
      .send({ items: [{ resourceId: resource.body.id, quantity: stock, type: 'IN' }] })
      .expect(201)
  }
  await api
    .post('/services')
    .set(auth)
    .send({
      name: `Revisão ${randomUUID()}`,
      description: 'Revisão',
      price,
      resources: [{ resourceId: resource.body.id, quantity: quantityPerService }],
    })
  const service = await prisma.service.findFirstOrThrow({ orderBy: { createdAt: 'desc' } })
  return { resourceId: resource.body.id, serviceId: service.id }
}

export function orderPayload(serviceIds, { document = '529.982.247-25', suffix = '1' } = {}) {
  return {
    client: {
      phone: '11999990000',
      document,
      documentType: 'CPF',
      address: {
        street: 'Rua das Flores',
        number: '10',
        neighborhood: 'Centro',
        city: 'São Paulo',
        state: 'SP',
        zipCode: '01000-000',
        country: 'BR',
      },
      user: { email: `cliente${suffix}@example.com`, name: `Cliente ${suffix}`, password: randomUUID() },
    },
    vehicle: { make: 'Fiat', model: 'Uno', year: 2015, vin: `VIN-${suffix}`, licensePlate: `ABC1D2${suffix}` },
    serviceIds,
    description: 'Barulho no motor',
  }
}

export async function openOrder(auth, serviceId, options) {
  const response = await api.post('/service-orders/full').set(auth).send(orderPayload([serviceId], options)).expect(201)
  return response.body.id
}

export function defineStatus(auth, orderId, status) {
  return api.put(`/service-orders/${orderId}/defineStatus`).set(auth).send({ status })
}

export function decide(auth, proposalId, status) {
  return api.patch(`/proposals/${proposalId}/updateStatus`).set(auth).send({ status })
}

export async function stockOf(resourceId) {
  const inventory = await prisma.inventory.findUnique({ where: { resourceId } })
  return inventory?.quantity ?? 0
}

export async function orderState(orderId) {
  const order = await prisma.service_Order.findUniqueOrThrow({
    where: { id: orderId },
    include: { status: { orderBy: { createdAt: 'asc' } } },
  })
  return { ...order, current: order.status.at(-1).status, history: order.status.map((entry) => entry.status) }
}
