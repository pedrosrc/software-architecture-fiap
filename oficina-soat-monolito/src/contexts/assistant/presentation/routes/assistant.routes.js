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

router.get('/tools/vehicles', asAssistant, AssistantController.listVehicles)
router.post('/tools/vehicles', asAssistant, validateBody(shapes.vehicle), AssistantController.proposeVehicle)
router.post(
  '/tools/vehicles/:id/changes',
  asAssistant,
  validateBody(shapes.vehicle),
  AssistantController.proposeVehicleChange
)
router.post('/tools/vehicles/:id/removal', asAssistant, AssistantController.proposeVehicleRemoval)

router.get('/tools/orders', asAssistant, AssistantController.listOrders)
router.get('/tools/orders/:id', asAssistant, AssistantController.getOrder)

router.get('/tools/budgets', asAssistant, AssistantController.listBudgets)
router.post('/tools/budgets/:id/approval', asAssistant, AssistantController.proposeApproval)
router.post(
  '/tools/budgets/:id/refusal',
  asAssistant,
  validateBody(shapes.budgetRefusal),
  AssistantController.proposeRefusal
)

router.get('/tools/profile', asAssistant, AssistantController.getProfile)
router.post(
  '/tools/profile/changes',
  asAssistant,
  validateBody(shapes.profileChange),
  AssistantController.proposeProfileChange
)
router.post('/tools/profile/email', asAssistant, validateBody(shapes.emailChange), AssistantController.proposeEmailChange)

export default router
