import { Router } from 'express'
import { AppointmentController } from '../controllers/appointment.controller.js'
import { authMiddleware, requireRole } from '../../../../../shared/http/middlewares/auth.js'
import { validateBody } from '../../../../../shared/http/middlewares/validate-body.js'
import { shapes } from '../../../../../shared/http/body-shapes.js'

const router = Router()
const staffOnly = requireRole(['ADMIN', 'MECHANIC'])

router.use(authMiddleware)
router.get('/services', AppointmentController.services)
router.get('/availability', AppointmentController.availability)
router.get('/', AppointmentController.list)
router.get('/:id', AppointmentController.get)
router.post('/', validateBody(shapes.appointment), AppointmentController.book)
router.patch('/:id/cancel', validateBody(shapes.appointmentCancellation), AppointmentController.cancel)
router.patch('/:id/confirm', staffOnly, AppointmentController.confirm)
router.post('/:id/check-in', staffOnly, validateBody(shapes.appointmentCheckIn), AppointmentController.checkIn)

export default router
