import { randomUUID } from 'node:crypto'
import { api, prisma, resetDatabase, createAdmin } from './support.js'

describe('FAQ', () => {
  let admin

  beforeAll(async () => {
    await resetDatabase()
    admin = await createAdmin()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  beforeEach(async () => {
    await prisma.faq.deleteMany()
  })

  const create = async (body) => (await api.post('/faqs').set(admin).send(body).expect(201)).body
  const listIds = async (query) => (await api.get('/faqs').query(query).set(admin).expect(200)).body.map((faq) => faq.id)

  it('leva uma dúvida pendente até a resposta, filtrando a fila, e a exclui', async () => {
    const pending = await create({ question: 'Fazem revisão de moto?' })
    const answered = await create({ question: 'Abre sábado?', answer: 'Até 12h' })
    expect(pending).toMatchObject({ answer: null, status: 'PENDING' })
    expect(answered).toMatchObject({ answer: 'Até 12h', status: 'ANSWERED' })

    expect(await listIds({})).toEqual([pending.id, answered.id])
    expect(await listIds({ status: 'PENDING' })).toEqual([pending.id])
    expect(await listIds({ status: 'ANSWERED' })).toEqual([answered.id])

    const updated = await api.patch(`/faqs/${pending.id}`).set(admin).send({ answer: 'Não' }).expect(200)
    expect(updated.body).toMatchObject({ question: pending.question, answer: 'Não', status: 'ANSWERED' })
    expect(await listIds({ status: 'PENDING' })).toEqual([])

    const reopened = await api.patch(`/faqs/${pending.id}`).set(admin).send({ answer: null }).expect(200)
    expect(reopened.body).toMatchObject({ answer: null, status: 'PENDING' })

    await api.delete(`/faqs/${pending.id}`).set(admin).expect(204)
    await api.get(`/faqs/${pending.id}`).set(admin).expect(404)
    await api.delete(`/faqs/${pending.id}`).set(admin).expect(400)
  })

  it('rejeita entradas inválidas', async () => {
    await api.post('/faqs').set(admin).send({}).expect(400)
    await api.post('/faqs').set(admin).send({ question: 'q', answer: 1 }).expect(400)
    await api.post('/faqs').set(admin).send({ question: 'q', status: 'ANSWERED' }).expect(400)
    await api.get('/faqs?status=OTHER').set(admin).expect(400)
    await api.get('/faqs?status=PENDING&status=ANSWERED').set(admin).expect(400)
    await api.patch(`/faqs/${randomUUID()}`).set(admin).send({ answer: 'a' }).expect(400)
    expect(await prisma.faq.count()).toBe(0)
  })

  it.each([
    ['post', '/faqs'],
    ['get', '/faqs'],
    ['get', `/faqs/${randomUUID()}`],
    ['patch', `/faqs/${randomUUID()}`],
    ['delete', `/faqs/${randomUUID()}`],
  ])('restringe %s %s ao ADMIN', async (method, path) => {
    await api[method](path).expect(401)

    const email = `${randomUUID()}@example.com`
    const password = randomUUID()
    await api.post('/auth/register').send({ email, name: 'Cliente', password, role: 'CLIENT' }).expect(201)
    const login = await api.post('/auth/login').send({ email, password }).expect(200)
    await api[method](path).set({ Authorization: `Bearer ${login.body.access_token}` }).expect(403)
  })
})
