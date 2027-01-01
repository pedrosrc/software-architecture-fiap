import prisma from '../../src/shared/database/prisma.js'
import { runInTransaction } from '../../src/shared/database/transaction.js'
import { UserRepository } from '../../src/contexts/identity/auth/infra/prisma/user.repository.js'
import { ClientRepository } from '../../src/contexts/identity/client/infra/prisma/client.repository.js'
import { ClientService } from '../../src/contexts/identity/client/application/services/client.service.js'
import { MechanicRepository } from '../../src/contexts/identity/mechanic/infra/prisma/mechanic.repository.js'
import { MechanicService } from '../../src/contexts/identity/mechanic/application/services/mechanic.service.js'
import { ResourceRepository } from '../../src/contexts/inventory/resources/infra/prisma/resource.repository.js'
import { ResourceService } from '../../src/contexts/inventory/resources/application/services/resource.service.js'
import { InventoryRepository } from '../../src/contexts/inventory/inventory/infra/prisma/inventory.repository.js'
import { StockTransactionRepository } from '../../src/contexts/inventory/stock_transaction/infra/prisma/stock-transaction.repository.js'
import { StockTransactionService } from '../../src/contexts/inventory/stock_transaction/application/services/stock-transaction.service.js'
import { ServiceRepository } from '../../src/contexts/workshop/services/infra/prisma/service.repository.js'
import { ServicesService } from '../../src/contexts/workshop/services/application/services/services.service.js'
import { VehicleRepository } from '../../src/contexts/workshop/vehicle/infra/prisma/vehicle.repository.js'
import { VehicleService } from '../../src/contexts/workshop/vehicle/application/services/vehicle.service.js'
import { ServiceOrderRepository } from '../../src/contexts/workshop/service_order/infra/prisma/service_order.repository.js'
import { ServiceOrderService } from '../../src/contexts/workshop/service_order/application/services/service_order.service.js'
import { createServiceOrderWorkflow } from '../../src/contexts/workshop/service_order/service_order.module.js'
import { ProposalRepository } from '../../src/contexts/billing/proposal/infra/prisma/proposal.repository.js'
import { ProposalService } from '../../src/contexts/billing/proposal/application/services/proposal.service.js'
import { FaqRepository } from '../../src/contexts/knowledge/faq/infra/prisma/faq.repository.js'
import { FaqService } from '../../src/contexts/knowledge/faq/application/services/faq.service.js'
import { createAppointmentService } from '../../src/contexts/workshop/appointment/appointment.module.js'
import { parseDate, slotsOfDay } from '../../src/contexts/workshop/appointment/domain/schedule.js'
import { ownerScope } from '../../src/shared/auth/ownership.js'
import { ACCOUNT_WITHOUT_CLIENT, ADMIN, APPOINTMENTS, CLIENTS, DEV_PASSWORD, FAQS, MECHANICS, RESOURCES, SERVICES } from './data.js'

const DECISIONS = ['ACCEPTED', 'REFUSED']

const users = new UserRepository()
const clients = new ClientRepository()
const mechanics = new MechanicRepository()
const resources = new ResourceRepository()
const inventories = new InventoryRepository()
const services = new ServiceRepository()
const vehicles = new VehicleRepository()
const serviceOrders = new ServiceOrderRepository()
const proposals = new ProposalRepository()

const clientService = new ClientService(clients, users)
const vehicleService = new VehicleService(vehicles, clients)
const serviceOrderService = new ServiceOrderService(
  serviceOrders,
  services,
  mechanics,
  vehicles,
  clients,
  inventories,
  clientService,
  vehicleService,
  createServiceOrderWorkflow(),
  proposals
)
const proposalService = new ProposalService(proposals, clients, serviceOrders, createServiceOrderWorkflow())

async function expectSuccess(label, operation) {
  const result = await operation
  if (result.errors?.length > 0) throw new Error(`${label}: ${JSON.stringify(result.errors)}`)
  return result
}

async function ensureUser({ name, email }, role) {
  return (await users.findByEmail(email)) ?? users.create({ name, email, role, password: DEV_PASSWORD })
}

async function ensureMechanic({ name, email }) {
  const existing = await prisma.mechanic.findFirst({ where: { user: { email } } })
  if (existing) return existing.id

  const service = new MechanicService(mechanics, users)
  const { mechanic } = await expectSuccess(email, service.create({ user: { name, email, password: DEV_PASSWORD } }))
  return mechanic.id
}

async function ensureResource({ name, description, price, stock }) {
  const existing = await prisma.resource.findUnique({ where: { name } })
  if (existing) return existing.id

  return runInTransaction(async () => {
    const service = new ResourceService(resources)
    const { resource } = await expectSuccess(name, service.create({ name, description, price }))
    if (stock > 0) {
      const movements = new StockTransactionService(new StockTransactionRepository(), inventories, resources)
      await expectSuccess(name, movements.create({ items: [{ resourceId: resource.id, quantity: stock, type: 'IN' }] }))
    }
    return resource.id
  })
}

async function ensureService({ name, description, price, resources: uses }, resourceIds) {
  const existing = await prisma.service.findFirst({ where: { name } })
  if (existing) return existing.id

  const required = Object.entries(uses).map(([key, quantity]) => ({ resourceId: resourceIds[key], quantity }))
  const catalog = new ServicesService(services, resources)
  const { service } = await expectSuccess(name, catalog.create({ name, description, price, resources: required }))
  return service.id
}

async function ensureClient({ name, email, document, documentType = 'CPF', phone, address }) {
  const existing = await clients.findByDocumentAndType(document, documentType)
  if (existing) return existing.id

  const data = { phone, document, documentType, address, user: { name, email, password: DEV_PASSWORD } }
  const { client } = await expectSuccess(email, clientService.create(data))
  return client.id
}

async function ensureVehicle(clientId, { removed, ...vehicle }) {
  const existing = await prisma.vehicle.findFirst({ where: { licensePlate: vehicle.licensePlate } })
  if (existing) return existing.id

  return runInTransaction(async () => {
    const created = await expectSuccess(vehicle.licensePlate, vehicleService.create({ ...vehicle, clientId }))
    if (removed) await expectSuccess(vehicle.licensePlate, vehicleService.delete(created.vehicle.id))
    return created.vehicle.id
  })
}

const findOrder = (vehicleId, description) =>
  prisma.service_Order.findFirst({ where: { vehicleId, description }, include: { proposal: true } })

async function decide(orderId, decision) {
  const { proposalId } = await prisma.service_Order.findUniqueOrThrow({ where: { id: orderId } })
  await expectSuccess(orderId, proposalService.updateStatus(proposalId, { status: decision }))
}

async function advance(orderId, steps) {
  for (const step of steps) {
    if (DECISIONS.includes(step)) await decide(orderId, step)
    else await expectSuccess(orderId, serviceOrderService.defineStatus(orderId, step))
  }
}

async function openOrder({ vehicleId, mechanicId, description, serviceIds }) {
  const data = { vehicleId, mechanicId, description, services: serviceIds }
  const { serviceOrder } = await expectSuccess(description, serviceOrderService.create(data))
  return serviceOrder.id
}

async function ensurePayment(orderId, status) {
  const { proposal } = await prisma.service_Order.findUniqueOrThrow({
    where: { id: orderId },
    include: { proposal: true },
  })
  await prisma.payment.upsert({
    where: { proposalId: proposal.id },
    update: {},
    create: { proposalId: proposal.id, amount: proposal.totalAmount, status },
  })
}

async function ensureOrder(order, context) {
  const vehicleId = context.vehicleIds[order.plate]
  if (await findOrder(vehicleId, order.description)) return

  await runInTransaction(async () => {
    const orderId = await openOrder({
      vehicleId,
      mechanicId: context.mechanicId,
      description: order.description,
      serviceIds: order.services.map((key) => context.serviceIds[key]),
    })
    await advance(orderId, order.steps)
    if (order.payment) await ensurePayment(orderId, order.payment)
  })
}

async function ensureSharedProposal(clientId, orders, context) {
  if (orders.length === 0) return
  if (await findOrder(context.vehicleIds[orders[0].plate], orders[0].description)) return

  await runInTransaction(async () => {
    const orderIds = []
    for (const order of orders) {
      orderIds.push(
        await openOrder({
          vehicleId: context.vehicleIds[order.plate],
          mechanicId: context.mechanicId,
          description: order.description,
          serviceIds: order.services.map((key) => context.serviceIds[key]),
        })
      )
    }
    const proposal = { title: 'Orçamento conjunto', description: 'Dois veículos', clientId, serviceOrders: orderIds }
    await expectSuccess(proposal.title, proposalService.create(proposal))
    for (const [index, orderId] of orderIds.entries()) await advance(orderId, orders[index].steps)
  })
}

async function seedClient(client, catalog) {
  const clientId = await ensureClient(client)
  const vehicleIds = {}
  for (const vehicle of client.vehicles) {
    vehicleIds[vehicle.licensePlate] = await ensureVehicle(clientId, vehicle)
  }

  const context = { ...catalog, vehicleIds }
  for (const order of client.orders.filter(({ sharedProposal }) => !sharedProposal)) await ensureOrder(order, context)
  await ensureSharedProposal(clientId, client.orders.filter(({ sharedProposal }) => sharedProposal), context)

  if (client.removed) {
    const stored = await clients.findById(clientId)
    if (!stored.deletedAt) await expectSuccess(client.email, clientService.delete(clientId))
  }
}

function slotFrom(daysAhead, position) {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  return slotsOfDay(parseDate(date))[position] ?? slotFrom(daysAhead + 1, position)
}

async function ensureAppointment({ plate, services: keys, status, daysAhead, slot, notes, reason }, serviceIds) {
  const vehicle = await prisma.vehicle.findFirstOrThrow({ where: { licensePlate: plate, deletedAt: null }, include: { client: true } })
  if (await prisma.appointment.findFirst({ where: { vehicleId: vehicle.id } })) return

  const appointments = createAppointmentService()
  const scope = status === 'REQUESTED' ? ownerScope({ id: vehicle.client.userId, role: 'CLIENT' }) : null
  await runInTransaction(async () => {
    const data = { vehicleId: vehicle.id, serviceIds: keys.map((key) => serviceIds[key]), notes }
    const { id } = await appointments.book({ ...data, scheduledAt: slotFrom(daysAhead, slot).toISOString() }, scope)
    if (status === 'CANCELLED') await appointments.cancel(id, { reason })
  })
}

async function ensureFaq({ question, answer }) {
  if (await prisma.faq.findFirst({ where: { question } })) return
  await expectSuccess(question, new FaqService(new FaqRepository()).create({ question, answer }))
}

export async function seedDevelopmentData() {
  await ensureUser(ADMIN, 'ADMIN')
  await ensureUser(ACCOUNT_WITHOUT_CLIENT, 'CLIENT')

  const mechanicIds = []
  for (const mechanic of MECHANICS) mechanicIds.push(await ensureMechanic(mechanic))

  const resourceIds = {}
  for (const resource of RESOURCES) resourceIds[resource.key] = await ensureResource(resource)

  const serviceIds = {}
  for (const service of SERVICES) serviceIds[service.key] = await ensureService(service, resourceIds)

  for (const [index, client] of CLIENTS.entries()) {
    await seedClient(client, { serviceIds, mechanicId: mechanicIds[index % mechanicIds.length] })
  }

  for (const appointment of APPOINTMENTS) await ensureAppointment(appointment, serviceIds)

  for (const faq of FAQS) await ensureFaq(faq)
}
