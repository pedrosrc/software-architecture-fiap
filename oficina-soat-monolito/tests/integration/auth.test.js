import bcrypt from 'bcryptjs'
import { api, prisma, resetDatabase, createAdmin, createCatalog, openOrder, cpfFor } from './support.js'

jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: jest.fn() }) }))

describe('autenticação', () => {
  let admin
  let clientId

  beforeAll(async () => {
    await resetDatabase()
    admin = await createAdmin()
    const { serviceId } = await createCatalog(admin, { stock: 10 })
    await openOrder(admin, serviceId)
    clientId = (await prisma.client.findFirstOrThrow()).id
  })

  afterAll(() => prisma.$disconnect())

  it('não oferece mais a entrada só com CPF', async () => {
    await api.post('/auth/cpf').send({ cpf: '529.982.247-25' }).expect(404)
  })

  it('não expõe hashes de senha nas respostas', async () => {
    const response = await api.get(`/clients/${clientId}`).set(admin).expect(200)

    expect(response.body.user.email).toBe('cliente1@example.com')
    expect(JSON.stringify(response.body)).not.toContain('password')
  })

  it('bloqueia o auto-registro com perfil privilegiado e ignora campos extras', async () => {
    const data = { email: 'novo@example.com', name: 'Novo', password: 'senha-ficticia', document: cpfFor(1), phone: '11987654321' }

    await api.post('/auth/register').send({ ...data, role: 'ADMIN' }).expect(403)
    await api.post('/auth/register').send({ ...data, role: 'CLIENT', client: { connect: { id: clientId } } }).expect(201)

    const user = await prisma.user.findUniqueOrThrow({ where: { email: data.email }, include: { client: true } })
    expect(user.role).toBe('CLIENT')
    expect(user.client).toMatchObject({ document: data.document })
    expect(user.client.id).not.toBe(clientId)
  })

  it('exige CPF e telefone no auto-registro', async () => {
    const data = { email: 'sem-cpf@example.com', name: 'Sem CPF', password: 'senha-ficticia', role: 'CLIENT' }

    const response = await api.post('/auth/register').send(data).expect(400)

    expect(response.body.error).toEqual(['Telefone é obrigatório', 'CPF é obrigatório'])
    expect(await prisma.user.count({ where: { email: data.email } })).toBe(0)
  })

  it('não aceita refresh token como token de acesso', async () => {
    const registered = await api
      .post('/auth/register')
      .send({ email: 'outro@example.com', name: 'Outro', password: 'senha-ficticia', role: 'CLIENT', document: cpfFor(2), phone: '11987654321' })
      .expect(201)

    await api.get('/users/current_user').set({ Authorization: `Bearer ${registered.body.refresh_token}` }).expect(401)
    await api.get('/users/current_user').set({ Authorization: `Bearer ${registered.body.access_token}` }).expect(200)
  })

  it('expõe as rotas de saúde e responde 400 a JSON malformado', async () => {
    await api.get('/health/live').expect(200)
    await api.get('/health/ready').expect(200)
    await api.post('/auth/login').set('Content-Type', 'application/json').send('{').expect(400)
  })
})

describe('login por CPF ou e-mail com senha', () => {
  let adminAuth
  const password = 'senha-do-cliente'
  const login = (identifier, secret = password) => api.post('/auth/login').send({ identifier, password: secret })

  beforeEach(async () => {
    await resetDatabase()
    adminAuth = await createAdmin()
    const { serviceId } = await createCatalog(adminAuth, { stock: 10 })
    await openOrder(adminAuth, serviceId)
    await prisma.user.update({
      where: { email: 'cliente1@example.com' },
      data: { password: await bcrypt.hash(password, 4) },
    })
  })

  afterAll(() => prisma.$disconnect())

  it('aceita CPF com e sem pontuação, e-mail em qualquer caixa e o campo email', async () => {
    for (const identifier of ['529.982.247-25', '52998224725', ' Cliente1@Example.com ']) {
      const response = await login(identifier).expect(200)
      expect(response.body.user).toMatchObject({ email: 'cliente1@example.com', role: 'CLIENT' })
    }
    await api.post('/auth/login').send({ email: 'cliente1@example.com', password }).expect(200)
  })

  it('não diferencia conta inexistente de senha errada', async () => {
    const wrong = await login('cliente1@example.com', 'errada').expect(401)
    const unknown = await login('ninguem@example.com', 'errada').expect(401)

    expect(wrong.body).toEqual(unknown.body)
  })

  it('valida o formato do identificador e a presença da senha', async () => {
    await login('123.456.789-00').expect(400)
    await login('nem-cpf-nem-email').expect(400)
    await api.post('/auth/login').send({ identifier: '52998224725' }).expect(400)
    await api.post('/auth/login').send({ identifier: 52998224725, password }).expect(400)
  })

  it('bloqueia a sexta tentativa e libera depois da janela', async () => {
    for (let attempt = 0; attempt < 5; attempt++) await login('52998224725', 'errada').expect(401)

    const blocked = await login('529.982.247-25').expect(429)
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(890)
    expect(Number(blocked.headers['retry-after'])).toBeLessThanOrEqual(900)

    await prisma.loginThrottle.updateMany({ data: { windowStartedAt: new Date(Date.now() - 16 * 60 * 1000) } })
    await login('52998224725').expect(200)
  })

  it('limita tentativas simultâneas', async () => {
    const responses = await Promise.all(Array.from({ length: 12 }, () => login('cliente1@example.com', 'errada')))

    expect(responses.filter(({ status }) => status === 401)).toHaveLength(5)
    expect(responses.filter(({ status }) => status === 429)).toHaveLength(7)
  })

  it('zera a contagem depois de um acesso correto e não guarda o identificador', async () => {
    for (let attempt = 0; attempt < 4; attempt++) await login('52998224725', 'errada').expect(401)
    const [stored] = await prisma.loginThrottle.findMany()
    expect(stored.key).toMatch(/^[0-9a-f]{64}$/)

    await login('52998224725').expect(200)

    expect(await prisma.loginThrottle.count()).toBe(0)
  })

  it('recusa cadastro excluído por CPF e por e-mail', async () => {
    const { id } = await prisma.client.findFirstOrThrow()
    await api.delete(`/clients/${id}`).set(adminAuth).expect(204)

    await login('52998224725').expect(403)
    await login('cliente1@example.com').expect(403)
    await login('52998224725', 'errada').expect(401)
  })
})
