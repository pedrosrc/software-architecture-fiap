import eventBus from './src/shared/events/event-bus.js'
import { NodemailerAdapter } from './src/shared/notification/infra/nodemailer-adapter.js'
import { registerStatusChangeEmail } from './src/shared/notification/application/send-email-status-change.js'
import { registerProposalCreatedEmail } from './src/shared/notification/application/send-email-proposal-created.js'
import { registerEmailChangeEmails } from './src/shared/notification/application/send-email-change.js'
import { registerPasswordResetEmail } from './src/shared/notification/application/send-email-password-reset.js'
import { registerPaymentLinkListener } from './src/contexts/billing/payment/application/listeners/payment-link.listener.js'
import { createPaymentService } from './src/contexts/billing/payment/payment.module.js'

export function registerListeners(mailer = new NodemailerAdapter()) {
  registerStatusChangeEmail(eventBus, mailer)
  registerPasswordResetEmail(eventBus, mailer)
  registerEmailChangeEmails(eventBus, mailer)
  registerProposalCreatedEmail(eventBus, mailer)
  registerPaymentLinkListener(eventBus, createPaymentService(mailer))
}
