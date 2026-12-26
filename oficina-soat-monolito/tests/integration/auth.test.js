import { api, prisma, resetDatabase, createAdmin, createCatalog, openOrder } from './support.js'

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

  it('emite um token utilizável para o CPF de um cliente ativo', async () => {
    const login = await api.post('/auth/cpf').send({ cpf: '529.982.247-25' }).expect(200)

    const orders = await api
      .get(`/service-orders/client/${clientId}`)
      .set({ Authorization: `Bearer ${login.body.token}` })
      .expect(200)

    expect(orders.body).toHaveLength(1)
  })

  it('responde 400 para CPF inválido e para cliente inexistente', async () => {
    await api.post('/auth/cpf').send({ cpf: '123.456.789-00' }).expect(400)
    await api.post('/auth/cpf').send({ cpf: '111.444.777-35' }).expect(400)
    await api.post('/auth/cpf').send({}).expect(400)
  })

  it('não expõe hashes de senha nas respostas', async () => {
    const response = await api.get(`/clients/${clientId}`).set(admin).expect(200)

    expect(response.body.user.email).toBe('cliente1@example.com')
    expect(JSON.stringify(response.body)).not.toContain('password')
  })

  it('bloqueia o auto-registro com perfil privilegiado e ignora campos extras', async () => {
    const data = { email: 'novo@example.com', name: 'Novo', password: 'senha-ficticia' }

    await api.post('/auth/register').send({ ...data, role: 'ADMIN' }).expect(403)
    await api.post('/auth/register').send({ ...data, role: 'CLIENT', client: { connect: { id: clientId } } }).expect(201)

    const user = await prisma.user.findUniqueOrThrow({ where: { email: data.email }, include: { client: true } })
    expect(user).toMatchObject({ role: 'CLIENT', client: null })
  })

  it('não aceita refresh token como token de acesso', async () => {
    const registered = await api
      .post('/auth/register')
      .send({ email: 'outro@example.com', name: 'Outro', password: 'senha-ficticia', role: 'CLIENT' })
      .expect(201)

    await api.get('/users/current_user').set({ Authorization: `Bearer ${registered.body.refresh_token}` }).expect(401)
    await api.get('/users/current_user').set({ Authorization: `Bearer ${registered.body.access_token}` }).expect(200)
  })

  it('responde 403 para cliente inativo', async () => {
    await api.delete(`/clients/${clientId}`).set(admin).expect(204)

    await api.post('/auth/cpf').send({ cpf: '52998224725' }).expect(403)
  })

  it('expõe as rotas de saúde e responde 400 a JSON malformado', async () => {
    await api.get('/health/live').expect(200)
    await api.get('/health/ready').expect(200)
    await api.post('/auth/cpf').set('Content-Type', 'application/json').send('{').expect(400)
  })
})
