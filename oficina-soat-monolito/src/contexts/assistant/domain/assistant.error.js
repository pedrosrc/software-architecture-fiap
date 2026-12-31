import { BusinessError } from '../../../shared/errors/business-error.js'

export class AssistantError extends BusinessError {
  constructor(errors, status = 400, retryAfter = undefined) {
    super(errors)
    this.status = status
    this.retryAfter = retryAfter
  }
}
