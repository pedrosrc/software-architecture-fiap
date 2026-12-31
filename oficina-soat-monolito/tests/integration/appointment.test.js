import { api, prisma, resetDatabase, createAdmin, createCatalog, cpfFor, createAccountWithoutClient } from './support.js'
import { parseDate, slotsOfDay } from '../../src/contexts/workshop/appointment/domain/schedule.js'

jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: jest.fn() }) }))

const DAY_MS = 24 * 60 * 60 * 1000

function upcomingSlots() {
  for (let ahead = 2; ; ahead++) {
    const date = new Date(Date.now() + ahead * DAY_MS).toISOString().slice(0, 10)
    const slots = slotsOfDay(parseDate(date))
    if (slots.length > 0) return { date, slots: slots.map((slot) => slot.toISOString()) }
  }
}

const { date, slots } = upcomingSlots()
let admin
let serviceId
let registrations

async function createCustomer() {
  const number = ++registrations
  const registered = await api
    .post('/auth/register')
    .send({ name: `Cliente ${number}`, email: `c${number}@example.com`, password: 'senha-ficticia', role: 'CLIENT', document: cpfFor(number), phone: '11987654321' })
    .expect(201)
  const auth = { Authorization: `Bearer ${registered.body.access_token}` }
  const vehicle = await api
    .post('/vehicles')
    .set(auth)
    .send({ make: 'Fiat', model: 'Uno', year: 2015, vin: `VIN-${number}`, licensePlate: `ABC1D${10 + number}` })
    .expect(201)
  return { auth, vehicleId: vehicle.body.id }
}

const book = (auth, vehicleId, data = {}) =>
  api.post('/appointments').set(auth).send({ vehicleId, serviceIds: [serviceId], scheduledAt: slots[0], ...data })

beforeEach(async () => {
  await resetDatabase()
  registrations = 0
  admin = await createAdmin()
  ;({ serviceId } = await createCatalog(admin, { stock: 10 }))
})

afterAll(() => prisma.$disconnect())

describe('agendamento', () => {
  it('mostra ao cliente os serviços sem os dados internos', async () => {
    const { auth } = await createCustomer()

    const response = await api.get('/appointments/services').set(auth).expect(200)

    expect(response.body).toEqual([{ id: serviceId, name: expect.any(String), description: 'Revisão', price: 150 }])
    await api.get('/appointments/services').expect(401)
  })

  it('solicita, confirma e abre a ordem de serviço na chegada uma única vez', async () => {
    const { auth, vehicleId } = await createCustomer()

    const requested = await book(auth, vehicleId, { notes: ' Barulho ao frear ' }).expect(201)
    expect(requested.body).toMatchObject({ status: 'REQUESTED', notes: 'Barulho ao frear', serviceOrderId: null })
    expect(requested.body).not.toHaveProperty('client')
    const { id } = requested.body

    await api.patch(`/appointments/${id}/confirm`).set(auth).expect(403)
    await api.post(`/appointments/${id}/check-in`).set(admin).send({}).expect(409)
    const confirmed = await api.patch(`/appointments/${id}/confirm`).set(admin).expect(200)
    expect(confirmed.body.client).toMatchObject({ name: 'Cliente 1' })

    const attempts = await Promise.all([1, 2].map(() => api.post(`/appointments/${id}/check-in`).set(admin).send({})))
    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 409])
    expect(await prisma.service_Order.count()).toBe(1)

    const done = await api.get(`/appointments/${id}`).set(auth).expect(200)
    const order = await prisma.service_Order.findUniqueOrThrow({ where: { id: done.body.serviceOrderId } })
    expect(done.body.status).toBe('COMPLETED')
    expect(order).toMatchObject({ vehicleId, description: 'Barulho ao frear' })
    await api.patch(`/appointments/${id}/cancel`).set(auth).send({}).expect(409)
  })

  it('já nasce confirmado quando a equipe agenda', async () => {
    const { vehicleId } = await createCustomer()

    const response = await book(admin, vehicleId).expect(201)

    expect(response.body.status).toBe('CONFIRMED')
  })

  it('não vende mais vagas que o horário tem, mesmo com pedidos simultâneos', async () => {
    const customers = []
    for (let index = 0; index < 5; index++) customers.push(await createCustomer())

    const responses = await Promise.all(customers.map(({ auth, vehicleId }) => book(auth, vehicleId)))

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 201, 409, 409, 409])
    const availability = await api.get(`/appointments/availability?date=${date}`).set(admin).expect(200)
    expect(availability.body.map(({ scheduledAt }) => scheduledAt)).not.toContain(slots[0])
    expect(availability.body[0]).toEqual({ scheduledAt: slots[1], available: 2 })
  })

  it('aceita um só agendamento ativo por veículo e libera a vaga no cancelamento', async () => {
    const { auth, vehicleId } = await createCustomer()

    const responses = await Promise.all([slots[0], slots[1]].map((scheduledAt) => book(auth, vehicleId, { scheduledAt })))
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409])

    const { id, scheduledAt } = responses.find(({ status }) => status === 201).body
    const cancelled = await api.patch(`/appointments/${id}/cancel`).set(auth).send({ reason: 'Viagem' }).expect(200)
    expect(cancelled.body).toMatchObject({ status: 'CANCELLED', cancellationReason: 'Viagem' })
    await book(auth, vehicleId, { scheduledAt }).expect(201)
  })

  it('não deixa um cliente ver nem mexer no agendamento ou no veículo de outro', async () => {
    const owner = await createCustomer()
    const stranger = await createCustomer()
    const { body } = await book(owner.auth, owner.vehicleId).expect(201)

    await book(stranger.auth, owner.vehicleId, { scheduledAt: slots[1] }).expect(404)
    await api.get(`/appointments/${body.id}`).set(stranger.auth).expect(404)
    await api.patch(`/appointments/${body.id}/cancel`).set(stranger.auth).send({}).expect(404)
    const list = await api.get('/appointments').set(stranger.auth).expect(200)

    expect(list.body).toEqual([])
    const { auth: withoutClient } = await createAccountWithoutClient()
    await book(withoutClient, owner.vehicleId).expect(404)
    expect((await prisma.appointment.findUniqueOrThrow({ where: { id: body.id } })).status).toBe('REQUESTED')
  })

  it('filtra por situação e dia para a equipe', async () => {
    const { auth, vehicleId } = await createCustomer()
    await book(auth, vehicleId).expect(201)

    const found = await api.get(`/appointments?status=REQUESTED&date=${date}`).set(admin).expect(200)
    const other = await api.get('/appointments?status=CONFIRMED').set(admin).expect(200)

    expect(found.body).toHaveLength(1)
    expect(other.body).toEqual([])
    await api.get('/appointments?status=OUTRA').set(admin).expect(400)
    await api.get('/appointments?date=ontem').set(admin).expect(400)
    await api.get('/appointments/availability').set(admin).expect(400)
  })

  it.each([
    ['horário passado', { scheduledAt: '2020-01-06T12:00:00Z' }, 400],
    ['horário sem fuso', { scheduledAt: '2027-01-05T09:00:00' }, 400],
    ['sem serviços', { serviceIds: [] }, 400],
    ['serviço repetido', { serviceIds: ['a', 'a'] }, 400],
    ['serviço inexistente', { serviceIds: ['nao-existe'] }, 400],
    ['observação longa', { notes: 'x'.repeat(501) }, 400],
    ['tipo errado', { serviceIds: 'x' }, 400],
  ])('recusa %s', async (_, data, status) => {
    const { auth, vehicleId } = await createCustomer()

    await book(auth, vehicleId, data).expect(status)

    expect(await prisma.appointment.count()).toBe(0)
  })

  it('some da agenda e libera a vaga quando o veículo é excluído', async () => {
    const { auth, vehicleId } = await createCustomer()
    const { body } = await book(auth, vehicleId).expect(201)

    await api.delete(`/vehicles/${vehicleId}`).set(auth).expect(204)

    expect((await api.get('/appointments').set(admin).expect(200)).body).toEqual([])
    const availability = await api.get(`/appointments/availability?date=${date}`).set(admin).expect(200)
    expect(availability.body[0]).toEqual({ scheduledAt: slots[0], available: 2 })
    await api.post(`/appointments/${body.id}/check-in`).set(admin).send({}).expect(404)
  })
})
