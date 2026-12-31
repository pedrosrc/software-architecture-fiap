import { AssistantService } from './application/assistant.service.js'
import { cancelAppointmentAction } from './application/actions/cancel-appointment.action.js'
import { AssistantActionRepository } from './infra/prisma/assistant-action.repository.js'
import { AgentClient } from './infra/http/agent.client.js'
import { LoginThrottleRepository } from '../identity/auth/infra/prisma/login-throttle.repository.js'
import { createAppointmentService } from '../workshop/appointment/appointment.module.js'

export function createAssistant() {
  const appointmentService = createAppointmentService()
  const assistantService = new AssistantService({
    actionRepository: new AssistantActionRepository(),
    throttleRepository: new LoginThrottleRepository(),
    agentClient: new AgentClient(),
    actions: { CANCEL_APPOINTMENT: cancelAppointmentAction(appointmentService) },
  })
  return { assistantService, appointmentService }
}
