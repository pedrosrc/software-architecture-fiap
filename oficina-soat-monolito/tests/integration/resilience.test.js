import nodemailer from 'nodemailer'
import { api, prisma, resetDatabase, createAdmin, createCatalog, openOrder, decide, orderState, defineStatus, stockOf, waitFor } from './support.js'
import { runInTransaction } from '../../src/shared/database/transaction.js'
import { publishAfterCommit } from '../../src/shared/events/event-bus.js'
import eventBus from '../../src/shared/events/event-bus.js'
import { ProposalRepository } from '../../src/contexts/billing/proposal/infra/prisma/proposal.repository.js'

jest.mock('nodemailer', () => {
  const sendMail = jest.fn()
  return { createTransport: () => ({ sendMail }) }
})

const gatewayFetch = jest.fn()
const originalFetch = globalThis.fetch

const hang = (url, { signal }) =>
  new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))))
const reply = (body) => async () => new Response(JSON.stringify(body), { status: 200 })

const raiseDeadlock = () =>
  prisma.$executeRawUnsafe("DO $$ BEGIN RAISE EXCEPTION 'forced' USING ERRCODE = '40P01'; END $$")

let admin
let serviceId
let resourceId
let orderId
let proposalId

beforeEach(async () => {
  await resetDatabase()
  admin = await createAdmin()
  ;({ serviceId, resourceId } = await createCatalog(admin, { stock: 10 }))
  orderId = await openOrder(admin, serviceId)
  await defineStatus(admin, orderId, 'WAITING_APPROVAL').expect(200)
  proposalId = (await orderState(orderId)).proposalId
  globalThis.fetch = gatewayFetch
  gatewayFetch.mockReset()
})

afterEach(() => {
  globalThis.fetch = originalFetch
  jest.restoreAllMocks()
})

afterAll(() => prisma.$disconnect())

describe('gateway lento', () => {
  const notify = () => api.post('/payments/callback').send({ type: 'payment', data: { id: '1' } })

  it('responde 503 quando a consulta não termina, sem tentar de novo', async () => {
    gatewayFetch.mockImplementation(hang)
    const started = Date.now()

    await notify().expect(503)

    expect(Date.now() - started).toBeLessThan(9000)
    expect(gatewayFetch).toHaveBeenCalledTimes(1)
  }, 30000)

  it('responde 503 quando a consulta feita dentro da transação não termina', async () => {
    const body = { status: 'approved', transaction_amount: 150, external_reference: proposalId }
    gatewayFetch.mockImplementationOnce(reply(body)).mockImplementation(hang)

    await notify().expect(503)

    expect(gatewayFetch).toHaveBeenCalledTimes(2)
    expect(await prisma.payment.count()).toBe(0)
  }, 30000)

  it('responde 503 quando o corpo da resposta não chega', async () => {
    gatewayFetch.mockImplementation(async () => new Response(new ReadableStream({}), { status: 200 }))

    await notify().expect(503)
  }, 30000)
})

describe('deadlock', () => {
  const statusMails = () => nodemailer.createTransport().sendMail.mock.calls.length

  it('resolve um deadlock real e emite cada evento uma única vez', async () => {
    const other = await createCatalog(admin, { stock: 1 })
    const published = []
    eventBus.on('teste:commit', (name) => published.push(name))
    let waiting = 2
    let release
    const barrier = new Promise((resolve) => { release = resolve })
    const touch = (id) => prisma.resource.update({ where: { id }, data: { price: { increment: 1 } } })
    let attempts = 0

    const run = (name, first, second) => runInTransaction(async () => {
      attempts++
      await touch(first)
      if (--waiting === 0) release()
      await barrier
      await touch(second)
      publishAfterCommit('teste:commit', name)
    })

    await Promise.all([run('a', resourceId, other.resourceId), run('b', other.resourceId, resourceId)])

    expect(attempts).toBeGreaterThan(2)
    expect(published.sort()).toEqual(['a', 'b'])
  }, 30000)

  it('repete a decisão após um deadlock em consulta raw e envia o aviso uma única vez', async () => {
    const original = ProposalRepository.prototype.findForBilling
    let failures = 1
    jest.spyOn(ProposalRepository.prototype, 'findForBilling').mockImplementation(async function (id) {
      if (failures-- > 0) await raiseDeadlock()
      return original.call(this, id)
    })
    const before = statusMails()

    await decide(admin, proposalId, 'ACCEPTED').expect(200)

    await waitFor(() => expect(statusMails()).toBe(before + 1))
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(statusMails()).toBe(before + 1)
    expect((await orderState(orderId)).history).toEqual(['RECEIVED', 'WAITING_APPROVAL', 'IN_PROGRESS'])
  })

  it.each([
    ['decisão', 'findForBilling', () => decide(admin, proposalId, 'ACCEPTED')],
    ['PATCH', 'lockWithServiceOrders', () => api.patch(`/proposals/${proposalId}`).set(admin).send({ title: 'Novo' })],
    ['criação', 'lockWithServiceOrders', () =>
      api.post('/proposals').set(admin).send({ title: 't', description: 'd', clientId: 'x', serviceOrders: [orderId] })],
  ])('responde 503 na %s de orçamento quando o conflito persiste', async (_, method, send) => {
    jest.spyOn(ProposalRepository.prototype, method).mockImplementation(raiseDeadlock)

    const response = await send().expect(503)

    expect(response.body).toEqual({ error: 'Conflito de concorrência; tente novamente' })
    expect(await prisma.proposal.findUnique({ where: { id: proposalId } })).toMatchObject({ status: 'PENDING' })
    expect(await stockOf(resourceId)).toBe(8)
  })
})

describe('OS com orçamento decidido', () => {
  it.each(['ACCEPTED', 'REFUSED'])('não é restaurada com orçamento %s', async (status) => {
    await prisma.service_Order.update({ where: { id: orderId }, data: { deletedAt: new Date() } })
    await prisma.proposal.update({ where: { id: proposalId }, data: { status } })

    await api.patch(`/service-orders/${orderId}/restore`).set(admin).expect(400)

    expect((await orderState(orderId)).deletedAt).not.toBeNull()
    expect((await prisma.proposal.findUniqueOrThrow({ where: { id: proposalId } })).totalAmount).toBe(150)
  })
})
