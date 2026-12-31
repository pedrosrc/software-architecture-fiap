import { Router } from 'express'
import { AssistantController } from '../controllers/assistant.controller.js'
import { authMiddleware, delegatedAssistantAuth, requireRole } from '../../../../shared/http/middlewares/auth.js'
import { validateBody } from '../../../../shared/http/middlewares/validate-body.js'
import { shapes } from '../../../../shared/http/body-shapes.js'

const router = Router()
const clientOnly = requireRole(['CLIENT'])
const asUser = [authMiddleware, clientOnly]
const asAssistant = [delegatedAssistantAuth, clientOnly]

router.post('/chat', asUser, validateBody(shapes.assistantMessage), AssistantController.chat)
router.post('/actions/:id/confirm', asUser, AssistantController.confirm)
router.post('/actions/:id/discard', asUser, AssistantController.discard)
router.get('/tools/appointments', asAssistant, AssistantController.listAppointments)
router.post(
  '/tools/appointments/:id/cancellation',
  asAssistant,
  validateBody(shapes.appointmentCancellation),
  AssistantController.proposeCancellation
)

export default router
