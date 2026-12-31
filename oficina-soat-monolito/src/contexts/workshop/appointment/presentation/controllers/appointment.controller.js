import { createAppointmentService } from '../../appointment.module.js'
import { AppointmentError } from '../../domain/appointment.error.js'
import { ownerScope } from '../../../../../shared/auth/ownership.js'

const appointmentService = createAppointmentService()

const handle = (status, action) => async (req, res) => {
  try {
    return res.status(status).json(await action(req, ownerScope(req.user)))
  } catch (error) {
    if (!(error instanceof AppointmentError)) throw error
    return res.status(error.status).json({ error: error.errors })
  }
}

export const AppointmentController = {
  services: handle(200, () => appointmentService.listServices()),
  availability: handle(200, (req) => appointmentService.availability(req.query.date)),
  book: handle(201, (req, scope) => appointmentService.book(req.body, scope)),
  list: handle(200, (req, scope) => appointmentService.list(req.query, scope)),
  get: handle(200, (req, scope) => appointmentService.get(req.params.id, scope)),
  cancel: handle(200, (req, scope) => appointmentService.cancel(req.params.id, req.body, scope)),
  confirm: handle(200, (req) => appointmentService.confirm(req.params.id)),
  checkIn: handle(200, (req) => appointmentService.checkIn(req.params.id, req.body)),
}
