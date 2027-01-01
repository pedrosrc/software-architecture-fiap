import { jest } from '@jest/globals'
import nodemailer from 'nodemailer'
import { api, createAdmin, cpfFor, prisma, resetDatabase, waitFor } from './support.js'
import { generateToken } from '../../src/shared/auth/jwt.service.js'

const sent = []
let seed = 0

async function createClient() {
  seed += 1
  const email = `dados${seed}@example.com`
  const password = 'senha-ficticia'
  const registered = await api
    .post('/auth/register')
    .send({ email, password, name: 'Ana Souza', role: 'CLIENT', phone: '11987654321', document: cpfFor(seed) })
    .expect(201)
  const auth = { Authorization: `Bearer ${registered.body.access_token}` }
  const user = await prisma.user.findUnique({ where: { email } })
  const token = generateToken({ id: user.id, type: 'assistant', conversationId: 'conversa' }, '2m')
  return { auth, assistant: { Authorization: `Bearer ${token}` }, email, password, userId: user.id }
}

const profile = (client) => api.get('/assistant/tools/profile').set(client.assistant)
const propose = (client, path, body) => api.post(`/assistant/tools/profile/${path}`).set(client.assistant).send(body)
const confirm = (client, action, body = {}) =>
  api.post(`/assistant/actions/${action.id}/confirm`).set(client.auth).send(body)

const linkTokenSentTo = (email) =>
  waitFor(async () => {
    const message = sent.find(({ to, html }) => to === email && html.includes('token='))
    expect(message).toBeDefined()
    return message.html.match(/token=([\w-]+)/)[1]
  })

beforeAll(() => {
  jest.spyOn(nodemailer, 'createTransport').mockReturnValue({ sendMail: async (message) => sent.push(message) })
})

beforeEach(async () => {
  sent.length = 0
  await resetDatabase()
  await createAdmin()
})

afterAll(() => prisma.$disconnect())

describe('dados do cliente pelo assistente', () => {
  it('mostra o cadastro com o documento mascarado', async () => {
    const client = await createClient()

    const { body } = await profile(client).expect(200)

    expect(body).toEqual({
      name: 'Ana Souza',
      email: client.email,
      phone: '11987654321',
      documentType: 'CPF',
      document: expect.stringMatching(/^final \d{3}$/),
      address: null,
    })
  })

  it('altera nome, telefone e endereço somente depois da confirmação', async () => {
    const client = await createClient()
    const address = { street: 'Rua A', number: '10', neighborhood: 'Centro', city: 'São Paulo', state: 'SP', zipCode: '01000-000', country: 'Brasil' }

    const action = (
      await propose(client, 'changes', { name: 'Ana Lima', phone: '(11) 91234-5678', address }).expect(201)
    ).body
    expect(action.summary).toContain('nome para Ana Lima; telefone para 11912345678; logradouro para Rua A')
    expect((await profile(client)).body.name).toBe('Ana Souza')
    await confirm(client, action).expect(200)

    expect((await profile(client)).body).toMatchObject({ name: 'Ana Lima', phone: '11912345678', address })
    const moved = (await propose(client, 'changes', { address: { number: '22' } }).expect(201)).body
    await confirm(client, moved).expect(200)
    expect((await profile(client)).body.address).toMatchObject({ street: 'Rua A', number: '22' })
  })

  it('recusa dados inválidos já na proposta e ignora o documento', async () => {
    const client = await createClient()

    await propose(client, 'changes', { phone: '123' }).expect(400)
    await propose(client, 'changes', { address: null }).expect(400)
    await propose(client, 'changes', { address: { city: 'Santos' } }).expect(400)
    await propose(client, 'changes', { document: '11144477735' }).expect(400)
    await propose(client, 'email', { email: 'errado' }).expect(400)
    await propose(client, 'email', { email: client.email.toUpperCase() }).expect(400)
  })

  it('troca o e-mail só com a senha e o link enviado ao novo endereço', async () => {
    const client = await createClient()
    const action = (await propose(client, 'email', { email: 'Nova@Example.com' }).expect(201)).body
    expect(action.requiresPassword).toBe(true)

    await confirm(client, action).expect(400)
    await confirm(client, action, { password: 'errada' }).expect(400)
    expect(await prisma.emailChangeToken.count()).toBe(0)
    await confirm(client, action, { password: client.password }).expect(200)

    const token = await linkTokenSentTo('nova@example.com')
    await waitFor(() => expect(sent.map(({ to }) => to)).toContain(client.email))
    expect((await prisma.user.findUnique({ where: { id: client.userId } })).email).toBe(client.email)
    await api.post('/auth/email/confirm').send({ token }).expect(204)
    await api.post('/auth/email/confirm').send({ token }).expect(400)
    await api.post('/auth/login').send({ email: 'nova@example.com', password: client.password }).expect(200)
  })

  it('não revela nem toma um e-mail já usado', async () => {
    const owner = await createClient()
    const other = await createClient()
    const action = (await propose(other, 'email', { email: owner.email }).expect(201)).body

    await confirm(other, action, { password: other.password }).expect(200)

    expect(await prisma.emailChangeToken.count()).toBe(0)
  })

  it('limita as tentativas de senha', async () => {
    const client = await createClient()
    const action = (await propose(client, 'email', { email: 'nova@example.com' }).expect(201)).body

    for (let attempt = 0; attempt < 5; attempt++) await confirm(client, action, { password: 'errada' }).expect(400)

    await confirm(client, action, { password: client.password }).expect(429)
  })
})
