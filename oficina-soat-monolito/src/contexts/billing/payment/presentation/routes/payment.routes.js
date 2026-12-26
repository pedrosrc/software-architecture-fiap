import { Router } from 'express'
import { PaymentController } from '../controllers/payment.controller.js'
import { authMiddleware, requireRole } from '../../../../../shared/http/middlewares/auth.js'

const router = Router()

router.post('/callback', (req, res) => PaymentController.receivePayment(req, res))
router.get('/', authMiddleware, requireRole(['ADMIN']), (req, res) => PaymentController.getAll(req, res))
router.post(
  '/proposals/:proposalId/link',
  authMiddleware,
  requireRole(['ADMIN', 'MECHANIC']),
  (req, res) => PaymentController.sendLink(req, res)
)

export default router
