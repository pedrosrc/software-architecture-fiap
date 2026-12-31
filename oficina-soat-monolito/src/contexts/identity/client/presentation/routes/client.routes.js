import { Router } from 'express';
import { ClientController } from '../controllers/client.controller.js';
import { authMiddleware, requireRole } from '../../../../../shared/http/middlewares/auth.js';
import { validateBody } from '../../../../../shared/http/middlewares/validate-body.js';
import { shapes } from '../../../../../shared/http/body-shapes.js';

const router = Router();

router.get('/', authMiddleware, requireRole(['ADMIN']), (req, res) => ClientController.list(req, res));
router.get('/me', authMiddleware, requireRole(['CLIENT']), (req, res) => ClientController.getOwn(req, res));
router.post('/me', authMiddleware, requireRole(['CLIENT']), validateBody(shapes.ownClient), (req, res) => ClientController.createOwn(req, res));
router.get('/:id', authMiddleware, requireRole(['ADMIN', 'CLIENT']), (req, res) => ClientController.get(req, res));
router.post('/', authMiddleware, requireRole(['ADMIN']), validateBody(shapes.client), (req, res) => ClientController.create(req, res));
router.patch('/:id/restore', authMiddleware, requireRole(['ADMIN']), (req, res) => ClientController.restore(req, res));
router.patch('/:id', authMiddleware, requireRole(['ADMIN', 'CLIENT']), validateBody(shapes.client), (req, res) => ClientController.update(req, res));
router.delete('/:id', authMiddleware, requireRole(['ADMIN', 'CLIENT']), (req, res) => ClientController.delete(req, res));
router.post('/findByDocument', authMiddleware, requireRole(['ADMIN', 'CLIENT']), validateBody(shapes.document), (req, res) => ClientController.findByDocument(req, res));

export default router;