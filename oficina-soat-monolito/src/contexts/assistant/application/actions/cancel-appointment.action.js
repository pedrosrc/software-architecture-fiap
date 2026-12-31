import { AppointmentError } from '../../../workshop/appointment/domain/appointment.error.js'
import { ACTIVE_STATUSES, MESSAGES } from '../../../workshop/appointment/domain/constants/appointment.constants.js'
import { describeInstant } from '../describe-instant.js'

export const cancelAppointmentAction = (appointmentService) => ({
  async describe({ appointmentId, reason }, scope) {
    const appointment = await appointmentService.get(appointmentId, scope)
    if (!ACTIVE_STATUSES.includes(appointment.status)) throw new AppointmentError(MESSAGES.NOT_CANCELLABLE, 409)

    const { licensePlate, make, model } = appointment.vehicle
    return {
      params: { appointmentId: appointment.id, reason: reason?.trim() || null },
      summary: `Cancelar o agendamento de ${describeInstant(appointment.scheduledAt)} do veículo ${licensePlate} (${make} ${model})`,
    }
  },

  execute({ appointmentId, reason }, scope) {
    return appointmentService.cancel(appointmentId, { reason }, scope)
  },
})
