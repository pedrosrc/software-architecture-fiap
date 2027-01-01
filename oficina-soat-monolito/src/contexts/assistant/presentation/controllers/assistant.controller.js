import { createAssistant } from '../../assistant.module.js'
import { describeInstant } from '../../application/describe-instant.js'
import { ownerScope } from '../../../../shared/auth/ownership.js'
import { BusinessError } from '../../../../shared/errors/business-error.js'
import { AssistantError } from '../../domain/assistant.error.js'
import { MESSAGES } from '../../domain/assistant.constants.js'
import logger from '../../../../shared/observability/logger.js'

const { assistantService, appointmentService, vehicleService, orderQuery, budgetService, clientRepository } = createAssistant()

const handle = (status, action) => async (req, res) => {
  try {
    return res.status(status).json(await action(req))
  } catch (error) {
    if (!(error instanceof BusinessError) || !error.status) throw error
    if (error.retryAfter) res.set('Retry-After', String(error.retryAfter))
    return res.status(error.status).json({ error: error.errors })
  }
}

const logRead = (req, subject) =>
  logger.info(
    { assistant: { event: 'read', subject, userId: req.user.id, conversationId: req.token.conversationId } },
    'Consulta do assistente'
  )

async function listAppointments(req) {
  const appointments = await appointmentService.list({}, ownerScope(req.user))
  logRead(req, 'appointments')
  return appointments.map(({ id, scheduledAt, status, vehicle, services }) => ({
    id,
    when: describeInstant(scheduledAt),
    status,
    vehicle: { licensePlate: vehicle.licensePlate, make: vehicle.make, model: vehicle.model },
    services: services.map(({ name }) => name),
  }))
}

async function listVehicles(req) {
  const { vehicles } = await vehicleService.list(ownerScope(req.user))
  logRead(req, 'vehicles')
  return vehicles.map(({ id, make, model, year, licensePlate, vin }) => ({ id, make, model, year, licensePlate, vin }))
}

const describeOrder = ({ openedAt, history, ...order }) => ({
  ...order,
  openedAt: describeInstant(openedAt),
  ...(history && { history: history.map(({ status, at }) => ({ status, at: describeInstant(at) })) }),
})

async function listOrders(req) {
  const orders = await orderQuery.list(ownerScope(req.user))
  logRead(req, 'orders')
  return orders.map(describeOrder)
}

async function getOrder(req) {
  const order = await orderQuery.get(req.params.id, ownerScope(req.user))
  if (!order) throw new AssistantError(MESSAGES.ORDER_NOT_FOUND, 404)
  logRead(req, 'order')
  return describeOrder(order)
}

async function listBudgets(req) {
  const budgets = await budgetService.list(ownerScope(req.user))
  logRead(req, 'budgets')
  return budgets
}

const lastDigits = (document) => `final ${document.slice(-3)}`

async function getProfile(req) {
  const client = await clientRepository.findByUserId(req.user.id)
  if (!client || client.deletedAt) throw new AssistantError(MESSAGES.PROFILE_NOT_FOUND, 404)
  logRead(req, 'profile')
  const { street, number, complement, neighborhood, city, state, zipCode, country } = client.address ?? {}
  return {
    name: client.user.name,
    email: client.user.email,
    phone: client.phone,
    documentType: client.documentType,
    document: lastDigits(client.document),
    address: client.address && { street, number, complement, neighborhood, city, state, zipCode, country },
  }
}

const propose = (type, input) =>
  handle(201, (req) => assistantService.propose(req.user, req.token.conversationId, type, input(req)))

export const AssistantController = {
  chat: handle(200, (req) => assistantService.chat(req.user, req.body)),
  confirm: handle(200, (req) => assistantService.confirm(req.user, req.params.id, req.body)),
  discard: handle(200, (req) => assistantService.discard(req.user, req.params.id)),
  listAppointments: handle(200, listAppointments),
  listVehicles: handle(200, listVehicles),
  listOrders: handle(200, listOrders),
  getOrder: handle(200, getOrder),
  listBudgets: handle(200, listBudgets),
  getProfile: handle(200, getProfile),
  proposeProfileChange: propose('UPDATE_PROFILE', (req) => req.body),
  proposeEmailChange: propose('CHANGE_EMAIL', (req) => req.body),
  proposeApproval: propose('ACCEPT_BUDGET', (req) => ({ budgetId: req.params.id })),
  proposeRefusal: propose('REFUSE_BUDGET', (req) => ({ budgetId: req.params.id, reason: req.body.reason })),
  proposeCancellation: propose('CANCEL_APPOINTMENT', (req) => ({
    appointmentId: req.params.id,
    reason: req.body.reason,
  })),
  proposeVehicle: propose('CREATE_VEHICLE', (req) => req.body),
  proposeVehicleChange: propose('UPDATE_VEHICLE', (req) => ({ ...req.body, vehicleId: req.params.id })),
  proposeVehicleRemoval: propose('DELETE_VEHICLE', (req) => ({ vehicleId: req.params.id })),
}
