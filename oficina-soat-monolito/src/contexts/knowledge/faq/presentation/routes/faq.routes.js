import { Router } from 'express'
import { FaqController } from '../controllers/faq.controller.js'
import { authMiddleware, requireRole } from '../../../../../shared/http/middlewares/auth.js'
import { validateBody } from '../../../../../shared/http/middlewares/validate-body.js'
import { shapes } from '../../../../../shared/http/body-shapes.js'

const router = Router()

router.post('/', authMiddleware, requireRole(['ADMIN']), validateBody(shapes.faq), (req, res) => FaqController.create(req, res))
router.get('/', authMiddleware, requireRole(['ADMIN']), (req, res) => FaqController.list(req, res))
router.get('/:id', authMiddleware, requireRole(['ADMIN']), (req, res) => FaqController.get(req, res))
router.patch('/:id', authMiddleware, requireRole(['ADMIN']), validateBody(shapes.faq), (req, res) => FaqController.update(req, res))
router.delete('/:id', authMiddleware, requireRole(['ADMIN']), (req, res) => FaqController.delete(req, res))

export default router
