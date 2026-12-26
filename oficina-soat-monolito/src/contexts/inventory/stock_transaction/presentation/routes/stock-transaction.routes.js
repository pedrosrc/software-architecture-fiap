import { Router } from 'express';
import { StockTransactionController } from '../controllers/stock-transaction.controller.js';
import { authMiddleware, requireRole } from '../../../../../shared/http/middlewares/auth.js';
import { validateBody } from '../../../../../shared/http/middlewares/validate-body.js';
import { shapes } from '../../../../../shared/http/body-shapes.js';

const router = Router();

router.post('/', authMiddleware, requireRole(['ADMIN', 'MECHANIC']), validateBody(shapes.stockTransaction), (req, res) => StockTransactionController.create(req, res));
router.get('/', authMiddleware, requireRole(['ADMIN', 'MECHANIC']), (req, res) => StockTransactionController.list(req, res));
router.get('/:id', authMiddleware, requireRole(['ADMIN', 'MECHANIC']), (req, res) => StockTransactionController.get(req, res));
router.delete('/:id', authMiddleware, requireRole(['ADMIN']), (req, res) => StockTransactionController.delete(req, res));

export default router;