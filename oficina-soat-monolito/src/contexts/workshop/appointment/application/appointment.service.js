import { runInTransaction } from '../../../../shared/database/transaction.js'
import { AppointmentError } from '../domain/appointment.error.js'
import { dayRange, isBookable, parseDate, parseInstant, scheduleSettings, slotsOfDay } from '../domain/schedule.js'
import {
  ACTIVE_STATUSES,
  APPOINTMENT_STATUSES,
  MAX_TEXT_LENGTH,
  MESSAGES,
} from '../domain/constants/appointment.constants.js'
import { presentAppointment } from './appointment.presenter.js'

function readText(value) {
  const text = value?.trim() || null
  if (text && text.length > MAX_TEXT_LENGTH) throw new AppointmentError(MESSAGES.TEXT_TOO_LONG)
  return text
}

function readDay(value) {
  const day = parseDate(value)
  if (day === null) throw new AppointmentError(MESSAGES.INVALID_DATE)
  return day
}

export class AppointmentService {
  constructor({ appointmentRepository, vehicleRepository, serviceRepository, serviceOrderService }) {
    this.appointmentRepository = appointmentRepository
    this.vehicleRepository = vehicleRepository
    this.serviceRepository = serviceRepository
    this.serviceOrderService = serviceOrderService
  }

  listServices() {
    return this.appointmentRepository.listServices()
  }

  async availability(date) {
    const slots = slotsOfDay(readDay(date))
    const taken = await this.appointmentRepository.countBySlot({ in: slots })
    const { slotsPerHour } = scheduleSettings()
    return slots
      .map((scheduledAt) => ({ scheduledAt, available: slotsPerHour - (taken.get(scheduledAt.getTime()) ?? 0) }))
      .filter(({ available }) => available > 0)
  }

  async book({ vehicleId, serviceIds, scheduledAt, notes }, scope = null) {
    const instant = parseInstant(scheduledAt)
    if (!instant) throw new AppointmentError(MESSAGES.INVALID_TIME)
    if (!isBookable(instant)) throw new AppointmentError(MESSAGES.OUTSIDE_HOURS)
    if (!serviceIds?.length || new Set(serviceIds).size !== serviceIds.length) {
      throw new AppointmentError(MESSAGES.SERVICES_REQUIRED)
    }
    const text = readText(notes)

    return runInTransaction(async () => {
      await this.lockVehicle(vehicleId, scope)
      await this.requireServices(serviceIds)
      if (await this.appointmentRepository.hasActive(vehicleId)) throw new AppointmentError(MESSAGES.VEHICLE_BUSY, 409)
      await this.reserveSlot(instant)

      const appointment = await this.appointmentRepository.create({
        vehicleId,
        serviceIds,
        scheduledAt: instant,
        notes: text,
        status: scope ? 'REQUESTED' : 'CONFIRMED',
      })
      return presentAppointment(appointment, scope)
    })
  }

  async list({ status, date }, scope = null) {
    if (status && !APPOINTMENT_STATUSES.includes(status)) throw new AppointmentError(MESSAGES.INVALID_STATUS)
    const scheduledAt = date ? dayRange(readDay(date)) : undefined
    const appointments = await this.appointmentRepository.list({ status, scheduledAt }, scope)
    return appointments.map((appointment) => presentAppointment(appointment, scope))
  }

  async get(id, scope = null) {
    return presentAppointment(await this.require(id, scope), scope)
  }

  async cancel(id, { reason } = {}, scope = null) {
    const data = { status: 'CANCELLED', cancellationReason: readText(reason) }
    return this.change(id, { from: ACTIVE_STATUSES, data, message: MESSAGES.NOT_CANCELLABLE }, scope)
  }

  async confirm(id) {
    return this.change(id, { from: ['REQUESTED'], data: { status: 'CONFIRMED' }, message: MESSAGES.NOT_CONFIRMABLE })
  }

  async checkIn(id, { mechanicId, description } = {}) {
    const text = readText(description)

    return runInTransaction(async () => {
      const appointment = await this.require(id)
      const moved = await this.appointmentRepository.move(id, ['CONFIRMED'], { status: 'COMPLETED' })
      if (!moved) throw new AppointmentError(MESSAGES.NOT_CHECKABLE, 409)

      const serviceIds = appointment.services.map(({ serviceId }) => serviceId)
      await this.requireServices(serviceIds)
      const { errors, serviceOrder } = await this.serviceOrderService.create({
        vehicleId: appointment.vehicleId,
        services: serviceIds,
        description: text ?? appointment.notes ?? appointment.services.map(({ service }) => service.name).join(', '),
        ...(mechanicId && { mechanicId }),
      })
      if (errors) throw new AppointmentError(errors)

      await this.appointmentRepository.setServiceOrder(id, serviceOrder.id)
      return presentAppointment(await this.require(id))
    })
  }

  async change(id, { from, data, message }, scope = null) {
    return runInTransaction(async () => {
      await this.require(id, scope)
      const moved = await this.appointmentRepository.move(id, from, data)
      if (!moved) throw new AppointmentError(message, 409)
      return presentAppointment(await this.require(id, scope), scope)
    })
  }

  async require(id, scope = null) {
    const appointment = await this.appointmentRepository.find(id, scope)
    if (!appointment) throw new AppointmentError(MESSAGES.NOT_FOUND, 404)
    return appointment
  }

  async lockVehicle(vehicleId, scope) {
    const locked = vehicleId && (await this.vehicleRepository.lockOwned(vehicleId, scope))
    const vehicle = locked ? await this.vehicleRepository.findById(vehicleId) : null
    if (!vehicle || vehicle.deletedAt) throw new AppointmentError(MESSAGES.VEHICLE_NOT_FOUND, 404)
  }

  async requireServices(serviceIds) {
    for (const serviceId of serviceIds) {
      const service = await this.serviceRepository.findById(serviceId)
      if (!service || service.deletedAt) throw new AppointmentError(MESSAGES.SERVICE_UNAVAILABLE)
    }
  }

  async reserveSlot(instant) {
    await this.appointmentRepository.lockSlot(instant)
    const taken = await this.appointmentRepository.countBySlot(instant)
    if ((taken.get(instant.getTime()) ?? 0) >= scheduleSettings().slotsPerHour) {
      throw new AppointmentError(MESSAGES.SLOT_FULL, 409)
    }
  }
}
