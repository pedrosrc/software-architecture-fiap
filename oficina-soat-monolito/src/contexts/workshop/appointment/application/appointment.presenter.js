export function presentAppointment(appointment, scope = null) {
  const { id, scheduledAt, status, notes, cancellationReason, serviceOrderId, createdAt, vehicle, services } = appointment
  return {
    id,
    scheduledAt,
    status,
    notes,
    cancellationReason,
    serviceOrderId,
    createdAt,
    vehicle: {
      id: vehicle.id,
      make: vehicle.make,
      model: vehicle.model,
      year: vehicle.year,
      licensePlate: vehicle.licensePlate,
    },
    services: services.map(({ service }) => ({ id: service.id, name: service.name, price: service.price })),
    ...(!scope && {
      client: { id: vehicle.client.id, name: vehicle.client.user.name, phone: vehicle.client.phone },
    }),
  }
}
