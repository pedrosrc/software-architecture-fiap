import { BusinessError } from '../../../../shared/errors/business-error.js'
import { ACTIVE_STATUSES } from '../../../workshop/appointment/domain/constants/appointment.constants.js'
import { describeInstant } from '../describe-instant.js'

const FIELD_LABELS = { make: 'marca', model: 'modelo', year: 'ano', licensePlate: 'placa', vin: 'chassi' }
const NOTHING_TO_CHANGE = 'Informe o que deve ser alterado no veículo'

export class VehicleActionError extends BusinessError {
  constructor(errors, status = 400) {
    super(errors)
    this.status = status
  }
}

async function succeed(operation) {
  const result = await operation
  if (result.errors?.length) throw new VehicleActionError(result.errors, result.notFound ? 404 : 400)
  return result
}

const nameOf = ({ make, model, year }) => `${make} ${model} ${year}`

const createVehicleAction = (vehicleService) => ({
  async describe(input, scope) {
    const { data } = await succeed(vehicleService.checkCreate(input, scope))
    return {
      params: data,
      summary: `Cadastrar o veículo ${data.licensePlate} (${nameOf(data)}, chassi ${data.vin})`,
    }
  },

  execute(params, scope) {
    return succeed(vehicleService.create(params, scope))
  },
})

const updateVehicleAction = (vehicleService) => ({
  async describe({ vehicleId, ...input }, scope) {
    const { vehicle, data } = await succeed(vehicleService.checkUpdate(vehicleId, input, scope))
    const changes = Object.fromEntries(Object.entries(data).filter(([field, value]) => value !== vehicle[field]))
    const described = Object.entries(changes).map(
      ([field, value]) => `${FIELD_LABELS[field]} de ${vehicle[field]} para ${value}`
    )
    if (described.length === 0) throw new VehicleActionError(NOTHING_TO_CHANGE)

    return {
      params: { vehicleId: vehicle.id, changes },
      summary: `Alterar o veículo ${vehicle.licensePlate}: ${described.join('; ')}`,
    }
  },

  execute({ vehicleId, changes }, scope) {
    return succeed(vehicleService.update(vehicleId, changes, scope))
  },
})

const deleteVehicleAction = (vehicleService, appointmentService) => ({
  async describe({ vehicleId }, scope) {
    const { vehicle } = await succeed(vehicleService.checkDelete(vehicleId, scope))
    const appointments = await appointmentService.list({}, scope)
    const booked = appointments.find(
      (appointment) => appointment.vehicle.id === vehicle.id && ACTIVE_STATUSES.includes(appointment.status)
    )
    const consequence = booked ? ` e desistir do agendamento de ${describeInstant(booked.scheduledAt)}` : ''

    return {
      params: { vehicleId: vehicle.id },
      summary: `Excluir o veículo ${vehicle.licensePlate} (${nameOf(vehicle)})${consequence}`,
    }
  },

  execute({ vehicleId }, scope) {
    return succeed(vehicleService.delete(vehicleId, scope))
  },
})

export const vehicleActions = (vehicleService, appointmentService) => ({
  CREATE_VEHICLE: createVehicleAction(vehicleService),
  UPDATE_VEHICLE: updateVehicleAction(vehicleService),
  DELETE_VEHICLE: deleteVehicleAction(vehicleService, appointmentService),
})
