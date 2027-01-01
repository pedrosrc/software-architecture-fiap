import { BusinessError } from '../../../../shared/errors/business-error.js'

export class ActionError extends BusinessError {
  constructor(errors, status = 400) {
    super(errors)
    this.status = status
  }
}
