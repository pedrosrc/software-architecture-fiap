import nodemailer from 'nodemailer'
import { generatePaymentLink, getPaymentById } from '../../src/contexts/billing/payment/infra/gateways/mercadopago/mercadopago.gateway.js'
import {
  api, prisma, resetDatabase, createAdmin, createCatalog, openOrder, orderPayload,
  defineStatus, decide, stockOf, orderState, waitFor,
} from './support.js'

jest.mock('nodemailer', () => {
  const sendMail = jest.fn()
  return { createTransport: () => ({ sendMail }) }
})
jest.mock('../../src/contexts/billing/payment/infra/gateways/mercadopago/mercadopago.gateway.js', () => ({
  generatePaymentLink: jest.fn(),
  getPaymentById: jest.fn(),
}))

const sentMails = () => nodemailer.createTransport().sendMail.mock.calls.map(([mail]) => mail)

describe('fluxo da ordem de serviço', () => {
  let admin

  beforeEach(async () => {
    await resetDatabase()
    nodemailer.createTransport().sendMail.mockClear()
    generatePaymentLink.mockResolvedValue({ paymentLink: 'https://pagamento.example.com/abc' })
    admin = await createAdmin()
  })

  afterAll(() => prisma.$disconnect())

  const proposalOf = async (orderId) => (await orderState(orderId)).proposalId

  it('vai da abertura ao pagamento baixando o estoque uma única vez', async () => {
    const { resourceId, serviceId } = await createCatalog(admin, { stock: 10 })
    const orderId = await openOrder(admin, serviceId)

    await defineStatus(admin, orderId, 'WAITING_APPROVAL').expect(200)
    expect(await stockOf(resourceId)).toBe(8)
    const proposalId = await proposalOf(orderId)
    expect(await prisma.proposal.findUnique({ where: { id: proposalId } })).toMatchObject({ totalAmount: 150, status: 'PENDING' })

    await decide(admin, proposalId, 'ACCEPTED').expect(200)
    const accepted = await orderState(orderId)
    expect(accepted.current).toBe('IN_PROGRESS')
    expect(accepted.status.at(-1).observation).toBe('Orçamento aprovado')

    await defineStatus(admin, orderId, 'FINISHED').expect(200)
    expect(await stockOf(resourceId)).toBe(8)

    await waitFor(() => {
      expect(sentMails().filter((mail) => mail.html.includes('https://pagamento.example.com/abc'))).toHaveLength(1)
    })
    expect(sentMails().map((mail) => mail.subject)).toEqual(
      expect.arrayContaining([`Nova proposta criada: Orçamento da OS ${orderId}`, `Atualização da OS #${orderId}`])
    )
    expect(generatePaymentLink).toHaveBeenCalledWith(expect.objectContaining({ id: proposalId, totalAmount: 150 }))

    getPaymentById.mockResolvedValue({ external_reference: proposalId, transaction_amount: 150, status: 'approved' })
    await api.post('/payments/callback').send({ type: 'payment', data: { id: '1001' } }).expect(201)
    await api.post('/payments/callback?topic=payment&id=1001').expect(201)

    getPaymentById.mockResolvedValue({ external_reference: proposalId, transaction_amount: 150, status: 'rejected' })
    await api.post('/payments/callback').send({ type: 'payment', data: { id: '1002' } }).expect(201)

    await api.get('/payments').expect(401)
    const payments = await api.get('/payments').set(admin).expect(200)
    expect(payments.body).toEqual([expect.objectContaining({ proposalId, amount: 150, status: 'APPROVED' })])

    await api.post(`/payments/proposals/${proposalId}/link`).set(admin).expect(409)
    await defineStatus(admin, orderId, 'IN_PROGRESS').expect(400)
    await defineStatus(admin, orderId, 'CANCELLED').expect(400)
    await defineStatus(admin, orderId, 'DELIVERED').expect(200)
    expect(await stockOf(resourceId)).toBe(8)
  })

  it('devolve o estoque e cancela a OS quando o orçamento é recusado', async () => {
    const { resourceId, serviceId } = await createCatalog(admin, { stock: 2 })
    const orderId = await openOrder(admin, serviceId)
    await defineStatus(admin, orderId, 'WAITING_APPROVAL').expect(200)

    await decide(admin, await proposalOf(orderId), 'REFUSED').expect(200)

    const state = await orderState(orderId)
    expect(state.history).toEqual(['RECEIVED', 'WAITING_APPROVAL', 'CANCELLED'])
    expect(state.status.at(-1).observation).toBe('Orçamento recusado')
    expect(state.stockReservedAt).toBeNull()
    expect(await stockOf(resourceId)).toBe(2)
    await defineStatus(admin, orderId, 'IN_PROGRESS').expect(400)
  })

  it('devolve o estoque no cancelamento direto e protege a transação de baixa', async () => {
    const { resourceId, serviceId } = await createCatalog(admin, { stock: 2 })
    const orderId = await openOrder(admin, serviceId)
    await defineStatus(admin, orderId, 'WAITING_APPROVAL').expect(200)
    const { stockReservationId } = await orderState(orderId)

    await api.delete(`/stock-transactions/${stockReservationId}`).set(admin).expect(400)
    await api.delete(`/service-orders/${orderId}`).set(admin).expect(400)
    await api.patch(`/service-orders/${orderId}`).set(admin).send({ services: [serviceId] }).expect(400)
    await defineStatus(admin, orderId, 'CANCELLED').expect(200)

    expect(await stockOf(resourceId)).toBe(2)
    await api.delete(`/stock-transactions/${stockReservationId}`).set(admin).expect(400)
    expect(await stockOf(resourceId)).toBe(2)
  })

  it('informa o mecânico atribuído sem expor dados da conta', async () => {
    const { serviceId } = await createCatalog(admin, { stock: 10 })
    const orderId = await openOrder(admin, serviceId)
    const user = { name: 'Marta', email: 'marta@example.com', password: 'senha-de-teste' }
    const mechanic = await api.post('/mechanics').set(admin).send({ user }).expect(201)
    await api.post(`/service-orders/${orderId}/setMechanic`).set(admin).send({ mechanicId: mechanic.body.id }).expect(200)

    const { body } = await api.get(`/service-orders/${orderId}`).set(admin).expect(200)

    expect(body.mechanic.id).toBe(mechanic.body.id)
    expect(body.mechanic.user).toEqual({ id: expect.any(String), name: 'Marta' })
  })

  it('não persiste nada quando falta estoque', async () => {
    const { resourceId, serviceId } = await createCatalog(admin, { stock: 1 })
    const orderId = await openOrder(admin, serviceId)

    const response = await defineStatus(admin, orderId, 'WAITING_APPROVAL').expect(400)

    expect(response.body.error[0]).toContain('Recurso insuficiente em estoque')
    expect((await orderState(orderId)).history).toEqual(['RECEIVED'])
    expect(await prisma.proposal.count()).toBe(0)
    expect(await prisma.stockTransaction.count()).toBe(1)
    expect(await stockOf(resourceId)).toBe(1)
  })

  it('desfaz cliente, usuário e veículo quando a criação completa falha', async () => {
    await api.post('/service-orders/full').set(admin).send(orderPayload(['inexistente'])).expect(400)

    expect(await prisma.client.count()).toBe(0)
    expect(await prisma.vehicle.count()).toBe(0)
    expect(await prisma.user.count()).toBe(1)
  })

  it('aceita somente uma decisão quando duas chegam juntas', async () => {
    const { resourceId, serviceId } = await createCatalog(admin, { stock: 2 })
    const orderId = await openOrder(admin, serviceId)
    await defineStatus(admin, orderId, 'WAITING_APPROVAL').expect(200)
    const proposalId = await proposalOf(orderId)

    const responses = await Promise.all([decide(admin, proposalId, 'REFUSED'), decide(admin, proposalId, 'REFUSED')])

    expect(responses.map((response) => response.status).sort()).toEqual([200, 400])
    expect(await stockOf(resourceId)).toBe(2)
    expect((await orderState(orderId)).history.filter((status) => status === 'CANCELLED')).toHaveLength(1)
    await decide(admin, proposalId, 'ACCEPTED').expect(400)
    await api.patch(`/proposals/${proposalId}`).set(admin).send({ status: 'PENDING' }).expect(400)
  })

  it('não deixa duas reservas concorrentes consumirem o mesmo estoque', async () => {
    const { resourceId, serviceId } = await createCatalog(admin, { stock: 2 })
    const first = await openOrder(admin, serviceId)
    const second = await openOrder(admin, serviceId, { document: '111.444.777-35', suffix: '2' })

    const responses = await Promise.all([
      defineStatus(admin, first, 'WAITING_APPROVAL'),
      defineStatus(admin, second, 'WAITING_APPROVAL'),
    ])

    expect(responses.map((response) => response.status).sort()).toEqual([200, 400])
    expect(await stockOf(resourceId)).toBe(0)
    expect(await prisma.proposal.count()).toBe(1)
    expect(await prisma.service_Order.count({ where: { stockReservedAt: { not: null } } })).toBe(1)
  })

  it('não reserva duas vezes no duplo clique da mesma OS', async () => {
    const { resourceId, serviceId } = await createCatalog(admin, { stock: 10 })
    const orderId = await openOrder(admin, serviceId)

    const responses = await Promise.all([
      defineStatus(admin, orderId, 'WAITING_APPROVAL'),
      defineStatus(admin, orderId, 'WAITING_APPROVAL'),
    ])

    expect(responses.map((response) => response.status).sort()).toEqual([200, 400])
    expect(await stockOf(resourceId)).toBe(8)
    expect(await prisma.proposal.count()).toBe(1)
  })

  it('baixa o estoque na finalização quando não houve reserva', async () => {
    const { resourceId, serviceId } = await createCatalog(admin, { stock: 5 })
    const orderId = await openOrder(admin, serviceId)

    await defineStatus(admin, orderId, 'DELIVERED').expect(400)
    await defineStatus(admin, orderId, 'FINISHED').expect(200)

    expect(await stockOf(resourceId)).toBe(3)
    expect((await orderState(orderId)).stockReservedAt).not.toBeNull()
    expect(await prisma.proposal.count()).toBe(0)
  })

  it('só cobra quando todas as ordens do orçamento terminam', async () => {
    const { serviceId } = await createCatalog(admin, { stock: 10 })
    const first = await openOrder(admin, serviceId)
    const owner = await prisma.client.findFirstOrThrow()
    const vehicle = await prisma.vehicle.findFirstOrThrow()
    const second = await api
      .post('/service-orders')
      .set(admin)
      .send({ vehicleId: vehicle.id, services: [serviceId], description: 'Segunda OS', stockReservedAt: new Date() })
      .expect(201)
    expect((await orderState(second.body.id)).stockReservedAt).toBeNull()
    const proposal = await api
      .post('/proposals')
      .set(admin)
      .send({ title: 'Conjunto', description: 'Duas ordens', clientId: owner.id, serviceOrders: [first, second.body.id] })
      .expect(201)
    await decide(admin, proposal.body.id, 'ACCEPTED').expect(200)

    await defineStatus(admin, first, 'FINISHED').expect(200)
    await api.post(`/payments/proposals/${proposal.body.id}/link`).set(admin).expect(409)
    expect(generatePaymentLink).not.toHaveBeenCalled()

    await defineStatus(admin, second.body.id, 'CANCELLED').expect(200)
    await waitFor(() => expect(generatePaymentLink).toHaveBeenCalledTimes(1))

    const resent = await api.post(`/payments/proposals/${proposal.body.id}/link`).set(admin).expect(200)
    expect(resent.body.paymentLink).toBe('https://pagamento.example.com/abc')
  })

  it('responde 500 no callback quando o gateway falha e 200 para status não tratado', async () => {
    getPaymentById.mockRejectedValueOnce(new Error('indisponível'))
    await api.post('/payments/callback').send({ type: 'payment', data: { id: '1' } }).expect(500)

    getPaymentById.mockResolvedValueOnce({ status: 'novo_status' })
    await api.post('/payments/callback').send({ type: 'payment', data: { id: '1' } }).expect(200)
    expect(await prisma.payment.count()).toBe(0)
  })
})
