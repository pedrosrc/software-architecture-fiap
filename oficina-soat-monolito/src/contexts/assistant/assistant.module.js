import { AssistantService } from './application/assistant.service.js'
import { cancelAppointmentAction } from './application/actions/cancel-appointment.action.js'
import { budgetActions } from './application/actions/budget.actions.js'
import { profileActions } from './application/actions/profile.actions.js'
import { vehicleActions } from './application/actions/vehicle.actions.js'
import { AssistantActionRepository } from './infra/prisma/assistant-action.repository.js'
import { AgentClient } from './infra/http/agent.client.js'
import { LoginThrottleRepository } from '../identity/auth/infra/prisma/login-throttle.repository.js'
import { ClientOrderQuery } from '../workshop/service_order/application/client-order.query.js'
import { ClientOrderRepository } from '../workshop/service_order/infra/prisma/client-order.repository.js'
import { createEmailChangeService } from '../identity/auth/email-change.module.js'
import { UserRepository } from '../identity/auth/infra/prisma/user.repository.js'
import { ClientService } from '../identity/client/application/services/client.service.js'
import { createClientBudgetService } from '../billing/proposal/proposal.module.js'
import { createAppointmentService } from '../workshop/appointment/appointment.module.js'
import { VehicleService } from '../workshop/vehicle/application/services/vehicle.service.js'
import { VehicleRepository } from '../workshop/vehicle/infra/prisma/vehicle.repository.js'
import { ClientRepository } from '../identity/client/infra/prisma/client.repository.js'

export function createAssistant() {
  const appointmentService = createAppointmentService()
  const vehicleService = new VehicleService(new VehicleRepository(), new ClientRepository())
  const budgetService = createClientBudgetService()
  const clientRepository = new ClientRepository()
  const userRepository = new UserRepository()
  const assistantService = new AssistantService({
    actionRepository: new AssistantActionRepository(),
    throttleRepository: new LoginThrottleRepository(),
    agentClient: new AgentClient(),
    actions: {
      CANCEL_APPOINTMENT: cancelAppointmentAction(appointmentService),
      ...vehicleActions(vehicleService, appointmentService),
      ...budgetActions(budgetService),
      ...profileActions({
        clientRepository,
        userRepository,
        clientService: new ClientService(clientRepository, userRepository),
        emailChangeService: createEmailChangeService(),
      }),
    },
  })
  const orderQuery = new ClientOrderQuery(new ClientOrderRepository())
  return { assistantService, appointmentService, vehicleService, orderQuery, budgetService, clientRepository }
}
