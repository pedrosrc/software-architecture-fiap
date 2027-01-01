import { api, createAdmin, createCatalog, cpfFor, defineStatus, prisma, resetDatabase } from './support.js'
import { generateToken } from '../../src/shared/auth/jwt.service.js'

let admin
let serviceId
let seed = 0

const VIN = '9BWZZZ377VT004251'
const data = { make: 'Fiat', model: 'Uno', year: 2015, vin: VIN, licensePlate: 'ABC1D23' }

async function createClient() {
  seed += 1
  const email = `veiculo${seed}@example.com`
  const registered = await api
    .post('/auth/register')
    .send({ email, password: 'senha-ficticia', name: 'Ana', role: 'CLIENT', phone: '11987654321', document: cpfFor(seed) })
    .expect(201)
  const auth = { Authorization: `Bearer ${registered.body.access_token}` }
  const user = await prisma.user.findUnique({ where: { email } })
  const token = generateToken({ id: user.id, type: 'assistant', conversationId: 'conversa' }, '2m')
  return { auth, assistant: { Authorization: `Bearer ${token}` } }
}

const addVehicle = async (client, changes = {}) =>
  (await api.post('/vehicles').set(client.auth).send({ ...data, ...changes }).expect(201)).body.id

const openOrder = async (vehicleId) =>
  (await api.post('/service-orders').set(admin).send({ vehicleId, services: [serviceId], description: 'Revisão' }).expect(201))
    .body.id

const propose = (client, path, body = {}) => api.post(`/assistant/tools/vehicles${path}`).set(client.assistant).send(body)

const confirm = (client, action) => api.post(`/assistant/actions/${action.id}/confirm`).set(client.auth)

const activeVehicles = () => prisma.vehicle.findMany({ where: { deletedAt: null } })

beforeEach(async () => {
  await resetDatabase()
  admin = await createAdmin()
  serviceId = (await createCatalog(admin, { stock: 10 })).serviceId
})

afterAll(() => prisma.$disconnect())

describe('exclusão de veículos', () => {
  it('é recusada enquanto houver ordem em andamento', async () => {
    const client = await createClient()
    const vehicleId = await addVehicle(client)
    const orderId = await openOrder(vehicleId)

    const refused = await api.delete(`/vehicles/${vehicleId}`).set(client.auth).expect(400)
    expect(refused.body.error[0]).toContain('ordem de serviço em andamento')
    await api.delete(`/vehicles/${vehicleId}`).set(admin).expect(400)

    await defineStatus(admin, orderId, 'CANCELLED').expect(200)
    await api.delete(`/vehicles/${vehicleId}`).set(client.auth).expect(204)
  })

  it('esconde o veículo do cliente, mas não da equipe', async () => {
    const client = await createClient()
    const vehicleId = await addVehicle(client)
    await api.delete(`/vehicles/${vehicleId}`).set(client.auth).expect(204)

    await api.get(`/vehicles/${vehicleId}`).set(client.auth).expect(404)
    await api.patch(`/vehicles/${vehicleId}`).set(client.auth).send({ model: 'Mobi' }).expect(404)
    await api.delete(`/vehicles/${vehicleId}`).set(client.auth).expect(404)
    const seen = await api.get(`/vehicles/${vehicleId}`).set(admin).expect(200)
    expect(seen.body.deletedAt).not.toBeNull()
  })

  it('libera placa e chassi, e impede restaurar se outro os usa', async () => {
    const first = await createClient()
    const second = await createClient()
    const oldId = await addVehicle(first)
    await api.post('/vehicles').set(second.auth).send(data).expect(400)
    await api.delete(`/vehicles/${oldId}`).set(first.auth).expect(204)

    const newId = await addVehicle(second)
    const refused = await api.patch(`/vehicles/${oldId}/restore`).set(admin).expect(400)
    expect(refused.body.error).toEqual(['VIN já existe em outro veículo', 'Placa já existe em outro veículo'])

    await api.delete(`/vehicles/${newId}`).set(second.auth).expect(204)
    await api.patch(`/vehicles/${oldId}/restore`).set(admin).expect(200)
  })

  it('mantém no banco uma só placa ativa', async () => {
    await addVehicle(await createClient())
    const { id, ...copy } = (await activeVehicles())[0]

    await expect(prisma.vehicle.create({ data: copy })).rejects.toMatchObject({ code: 'P2002' })
  })
})

describe('veículos pelo assistente', () => {
  it('cadastra, altera e exclui somente depois da confirmação', async () => {
    const client = await createClient()

    const created = await propose(client, '', { ...data, licensePlate: 'abc-1d23', clientId: 'outro' }).expect(201)
    expect(created.body.summary).toBe(`Cadastrar o veículo ABC1D23 (Fiat Uno 2015, chassi ${VIN})`)
    expect(await activeVehicles()).toEqual([])
    await confirm(client, created.body).expect(200)
    const [vehicle] = await activeVehicles()

    const changed = await propose(client, `/${vehicle.id}/changes`, { model: 'Mobi', year: 2015 }).expect(201)
    expect(changed.body.summary).toBe('Alterar o veículo ABC1D23: modelo de Uno para Mobi')
    expect((await activeVehicles())[0].model).toBe('Uno')
    await confirm(client, changed.body).expect(200)
    expect((await activeVehicles())[0].model).toBe('Mobi')

    const removed = await propose(client, `/${vehicle.id}/removal`).expect(201)
    expect(await activeVehicles()).toHaveLength(1)
    await confirm(client, removed.body).expect(200)
    expect(await activeVehicles()).toEqual([])
    const listed = await api.get('/assistant/tools/vehicles').set(client.assistant).expect(200)
    expect(listed.body).toEqual([])
  })

  it('não alcança veículos de outro cliente', async () => {
    const owner = await createClient()
    const intruder = await createClient()
    const vehicleId = await addVehicle(owner)

    expect((await api.get('/assistant/tools/vehicles').set(intruder.assistant).expect(200)).body).toEqual([])
    await propose(intruder, `/${vehicleId}/changes`, { model: 'Mobi' }).expect(404)
    await propose(intruder, `/${vehicleId}/removal`).expect(404)
    expect(await prisma.assistantAction.count()).toBe(0)
  })

  it('recusa já na proposta o que não poderia ser executado', async () => {
    const client = await createClient()
    const vehicleId = await addVehicle(client)
    await openOrder(vehicleId)

    await propose(client, '', data).expect(400)
    await propose(client, '', { ...data, vin: 'OUTRO', licensePlate: 'errada' }).expect(400)
    await propose(client, `/${vehicleId}/changes`, { model: 'Uno' }).expect(400)
    await propose(client, `/${vehicleId}/changes`, { year: 1 }).expect(400)
    await propose(client, `/${vehicleId}/removal`).expect(400)
    expect(await prisma.assistantAction.count()).toBe(0)
  })

  it('revalida as regras na confirmação', async () => {
    const client = await createClient()
    const vehicleId = await addVehicle(client)
    const removal = (await propose(client, `/${vehicleId}/removal`).expect(201)).body
    await openOrder(vehicleId)

    await confirm(client, removal).expect(400)

    expect(await activeVehicles()).toHaveLength(1)
    expect(await prisma.assistantAction.findUnique({ where: { id: removal.id } })).toMatchObject({ status: 'FAILED' })
  })
})
