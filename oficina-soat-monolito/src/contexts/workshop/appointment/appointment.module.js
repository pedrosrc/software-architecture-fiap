import { AppointmentService } from './application/appointment.service.js'
import { AppointmentRepository } from './infra/prisma/appointment.repository.js'
import { VehicleRepository } from '../vehicle/infra/prisma/vehicle.repository.js'
import { ServiceRepository } from '../services/infra/prisma/service.repository.js'
import { ServiceOrderService } from '../service_order/application/services/service_order.service.js'
import { ServiceOrderRepository } from '../service_order/infra/prisma/service_order.repository.js'
import { MechanicRepository } from '../../identity/mechanic/infra/prisma/mechanic.repository.js'

export function createAppointmentService() {
  const vehicleRepository = new VehicleRepository()
  const serviceRepository = new ServiceRepository()
  return new AppointmentService({
    appointmentRepository: new AppointmentRepository(),
    vehicleRepository,
    serviceRepository,
    serviceOrderService: new ServiceOrderService(
      new ServiceOrderRepository(),
      serviceRepository,
      new MechanicRepository(),
      vehicleRepository
    ),
  })
}
