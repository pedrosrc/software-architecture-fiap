import { BusinessError } from '../../../../shared/errors/business-error.js'

export class AppointmentError extends BusinessError {
  constructor(errors, status = 400) {
    super(errors)
    this.status = status
  }
}
