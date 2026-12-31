import { api, prisma, resetDatabase, createAdmin, createCatalog, openOrder, waitFor, createAccountWithoutClient } from './support.js'

const mockSendMail = jest.fn()
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: (message) => mockSendMail(message) }) }))

const CPF = '111.444.777-35'
const signUp = (data) =>
  api.post('/auth/register').send({ name: 'Nova Pessoa', email: 'nova@example.com', password: 'senha-inicial', role: 'CLIENT', document: CPF, phone: '11987654321', ...data })
const login = (identifier, password) => api.post('/auth/login').send({ identifier, password })
const bearer = (token) => ({ Authorization: `Bearer ${token}` })
const resetMails = () => mockSendMail.mock.calls.map(([mail]) => mail).filter(({ subject }) => subject === 'Defina sua senha')

async function requestResetToken(identifier, expected = 1) {
  await api.post('/auth/password/forgot').send({ identifier }).expect(202)
  const mail = await waitFor(() => {
    expect(resetMails()).toHaveLength(expected)
    return resetMails().at(-1)
  })
  return { to: mail.to, token: mail.html.match(/token=([\w-]+)/)[1] }
}

const nextSecond = () => new Promise((resolve) => setTimeout(resolve, 1100))

beforeEach(async () => {
  await resetDatabase()
  mockSendMail.mockClear()
})

afterAll(() => prisma.$disconnect())

describe('cadastro', () => {
  it('cria usuário e cliente juntos e permite entrar por CPF', async () => {
    const created = await signUp({ document: CPF, phone: '(11) 98765-4321' }).expect(201)

    const profile = await api.get('/clients/me').set(bearer(created.body.access_token)).expect(200)
    expect(profile.body).toMatchObject({ document: '11144477735', phone: '11987654321', address: null })
    await login(CPF, 'senha-inicial').expect(200)
  })

  it('não deixa usuário órfão quando o CPF é recusado', async () => {
    await signUp({ document: CPF, phone: '11987654321' }).expect(201)

    const duplicated = await signUp({ email: 'outra@example.com', document: CPF, phone: '11987654321' }).expect(400)
    await signUp({ email: 'outra@example.com', document: '123', phone: '11987654321' }).expect(400)

    expect(duplicated.body.error).toEqual([expect.stringContaining('recuperação de acesso')])
    expect(await prisma.user.count()).toBe(1)
  })

  it('resolve cadastros simultâneos do mesmo CPF sem erro interno', async () => {
    const responses = await Promise.all(
      ['a', 'b', 'c'].map((name) => signUp({ email: `${name}@example.com`, document: CPF, phone: '11987654321' }))
    )

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 400, 400])
    expect(await prisma.user.count()).toBe(1)
  })

  it('permite completar depois uma conta sem cliente, uma única vez', async () => {
    const { auth } = await createAccountWithoutClient()
    await api.get('/clients/me').set(auth).expect(404)

    await api.post('/clients/me').set(auth).send({ document: CPF, phone: '11987654321' }).expect(201)
    await api.post('/clients/me').set(auth).send({ document: '529.982.247-25', phone: '11987654321' }).expect(400)

    await api
      .post('/vehicles')
      .set(auth)
      .send({ make: 'Fiat', model: 'Uno', year: 2015, vin: 'VIN-NOVO', licensePlate: 'ABC1D23' })
      .expect(201)
  })

  it('exige endereço completo ao criar o endereço pelo PATCH', async () => {
    const created = await signUp({ document: CPF, phone: '11987654321' }).expect(201)
    const auth = bearer(created.body.access_token)
    const { body } = await api.get('/clients/me').set(auth).expect(200)

    await api.patch(`/clients/${body.id}`).set(auth).send({ address: { street: 'Rua A' } }).expect(400)
    const address = { street: 'Rua A', number: '1', neighborhood: 'Centro', city: 'São Paulo', state: 'SP', zipCode: '01000000', country: 'BR' }
    await api.patch(`/clients/${body.id}`).set(auth).send({ address }).expect(200)
  })

  it('não permite /clients/me à equipe', async () => {
    const admin = await createAdmin()

    await api.get('/clients/me').set(admin).expect(403)
  })
})

describe('recuperação e troca de senha', () => {
  async function workshopClient() {
    const admin = await createAdmin()
    const { serviceId } = await createCatalog(admin, { stock: 10 })
    await openOrder(admin, serviceId)
    mockSendMail.mockClear()
    return admin
  }

  it('deixa o cliente cadastrado pela oficina definir a senha pelo CPF, uma única vez', async () => {
    await workshopClient()
    for (let attempt = 0; attempt < 6; attempt++) await login('52998224725', 'errada')

    const { to, token } = await requestResetToken('529.982.247-25')
    expect(to).toBe('cliente1@example.com')
    await api.post('/auth/password/reset').send({ token, password: 'senha-escolhida' }).expect(204)

    await login('52998224725', 'senha-escolhida').expect(200)
    await api.post('/auth/password/reset').send({ token, password: 'outra-senha' }).expect(400)
  })

  it('não guarda o token e recusa o link vencido ou substituído', async () => {
    await workshopClient()
    const first = await requestResetToken('cliente1@example.com')
    const second = await requestResetToken('cliente1@example.com', 2)

    const stored = await prisma.passwordResetToken.findMany()
    expect(stored).toHaveLength(1)
    expect(stored[0].tokenHash).not.toContain(second.token)
    await api.post('/auth/password/reset').send({ token: first.token, password: 'senha-escolhida' }).expect(400)

    await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
    await api.post('/auth/password/reset').send({ token: second.token, password: 'senha-escolhida' }).expect(400)
  })

  it('responde igual para conta inexistente e limita os pedidos', async () => {
    const forgot = () => api.post('/auth/password/forgot').send({ identifier: 'ninguem@example.com' })

    for (let attempt = 0; attempt < 3; attempt++) await forgot().expect(202)
    await forgot().expect(429)

    expect(resetMails()).toHaveLength(0)
  })

  it('derruba as sessões anteriores ao trocar a senha', async () => {
    const before = await signUp().expect(201)
    await nextSecond()

    await api
      .post('/auth/password/change')
      .set(bearer(before.body.access_token))
      .send({ currentPassword: 'errada', newPassword: 'senha-nova' })
      .expect(400)
    const changed = await api
      .post('/auth/password/change')
      .set(bearer(before.body.access_token))
      .send({ currentPassword: 'senha-inicial', newPassword: 'senha-nova' })
      .expect(200)

    await api.get('/users/current_user').set(bearer(before.body.access_token)).expect(401)
    await api.post('/auth/refresh').send({ refresh_token: before.body.refresh_token }).expect(400)
    await api.get('/users/current_user').set(bearer(changed.body.access_token)).expect(200)
    await login('nova@example.com', 'senha-nova').expect(200)
  })

  it('derruba as sessões quando um ADMIN troca a senha de um usuário', async () => {
    const admin = await createAdmin()
    const user = await signUp().expect(201)
    await nextSecond()

    await api.patch(`/users/${user.body.user.id}`).set(admin).send({ password: 'definida-pelo-admin' }).expect(200)

    await api.get('/users/current_user').set(bearer(user.body.access_token)).expect(401)
  })
})
