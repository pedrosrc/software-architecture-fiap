import { PaymentService } from './application/services/payment.service.js'
import { PaymentRepository } from './infra/prisma/payment.repository.js'
import { ProposalRepository } from '../proposal/infra/prisma/proposal.repository.js'
import { NodemailerAdapter } from '../../../shared/notification/infra/nodemailer-adapter.js'

export function createPaymentService(mailer = new NodemailerAdapter()) {
  return new PaymentService(new PaymentRepository(), new ProposalRepository(), mailer)
}
