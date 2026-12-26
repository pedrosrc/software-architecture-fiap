import { Router } from 'express';
import { ResourceController } from '../controllers/resource.controller.js';
import { authMiddleware, requireRole } from '../../../../../shared/http/middlewares/auth.js';
import { validateBody } from '../../../../../shared/http/middlewares/validate-body.js';
import { shapes } from '../../../../../shared/http/body-shapes.js';

const router = Router();

router.post('/', authMiddleware, requireRole(['ADMIN']), validateBody(shapes.resource), (req, res) => ResourceController.create(req, res));
router.get('/', authMiddleware, requireRole(['ADMIN', 'MECHANIC']), (req, res) => ResourceController.list(req, res));
router.get('/:id', authMiddleware, requireRole(['ADMIN', 'MECHANIC']), (req, res) => ResourceController.get(req, res));
router.patch('/:id', authMiddleware, requireRole(['ADMIN']), validateBody(shapes.resource), (req, res) => ResourceController.update(req, res));
router.delete('/:id', authMiddleware, requireRole(['ADMIN']), (req, res) => ResourceController.delete(req, res));
router.patch('/:id/restore', authMiddleware, requireRole(['ADMIN']), (req, res) => ResourceController.restore(req, res));

export default router;