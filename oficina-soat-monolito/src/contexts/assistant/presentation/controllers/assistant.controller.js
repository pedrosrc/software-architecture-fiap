import { createAssistant } from '../../assistant.module.js'
import { describeInstant } from '../../application/describe-instant.js'
import { ownerScope } from '../../../../shared/auth/ownership.js'
import { BusinessError } from '../../../../shared/errors/business-error.js'
import logger from '../../../../shared/observability/logger.js'

const { assistantService, appointmentService } = createAssistant()

const handle = (status, action) => async (req, res) => {
  try {
    return res.status(status).json(await action(req))
  } catch (error) {
    if (!(error instanceof BusinessError) || !error.status) throw error
    if (error.retryAfter) res.set('Retry-After', String(error.retryAfter))
    return res.status(error.status).json({ error: error.errors })
  }
}

async function listAppointments(req) {
  const appointments = await appointmentService.list({}, ownerScope(req.user))
  logger.info(
    { assistant: { event: 'read', userId: req.user.id, conversationId: req.token.conversationId } },
    'Consulta do assistente aos agendamentos'
  )
  return appointments.map(({ id, scheduledAt, status, vehicle, services }) => ({
    id,
    when: describeInstant(scheduledAt),
    status,
    vehicle: { licensePlate: vehicle.licensePlate, make: vehicle.make, model: vehicle.model },
    services: services.map(({ name }) => name),
  }))
}

export const AssistantController = {
  chat: handle(200, (req) => assistantService.chat(req.user, req.body)),
  confirm: handle(200, (req) => assistantService.confirm(req.user, req.params.id)),
  discard: handle(200, (req) => assistantService.discard(req.user, req.params.id)),
  listAppointments: handle(200, listAppointments),
  proposeCancellation: handle(201, (req) =>
    assistantService.propose(req.user, req.token.conversationId, 'CANCEL_APPOINTMENT', {
      appointmentId: req.params.id,
      reason: req.body.reason,
    })
  ),
}
