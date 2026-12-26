import { currentStatus } from "../current_status.js";
import { finishedStatuses } from "../constants/service_order.constants.js";

export class ServiceOrder{
  constructor({ id, description, status, createdAt, updatedAt, deletedAt, proposal, services, mechanic, vehicle, stockReservedAt, stockReservationId }={}) {
    this.id = id;
    this.description = description;
    this.status = status;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
    this.deletedAt = deletedAt;
    this.proposal = proposal;
    this.services = services || [];
    this.mechanic = mechanic;
    this.vehicle = vehicle;
    this.stockReservedAt = stockReservedAt;
    this.stockReservationId = stockReservationId;
  }

  isFinished(){
    return finishedStatuses.includes(currentStatus(this.status));
  }
}