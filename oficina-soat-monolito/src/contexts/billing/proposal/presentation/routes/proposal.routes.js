import { Router } from 'express';
import { ProposalController } from '../controllers/proposal.controller.js'
import { authMiddleware, requireRole } from '../../../../../shared/http/middlewares/auth.js'
import { validateBody } from '../../../../../shared/http/middlewares/validate-body.js';
import { shapes } from '../../../../../shared/http/body-shapes.js';

const router = Router();

router.post(
  '/',
  authMiddleware,
  requireRole(['ADMIN', 'MECHANIC']),
  validateBody(shapes.proposal),
  (req, res) => ProposalController.create(req, res)
)
router.get(
  '/:id',
  authMiddleware,
  (req, res) => ProposalController.get(req, res)
)
router.get(
  '/',
  authMiddleware,
  requireRole(['ADMIN', 'MECHANIC']),
  (req, res) => ProposalController.list(req, res)
)
router.patch(
  '/:id',
  authMiddleware,
  requireRole(['ADMIN', 'MECHANIC']),
  validateBody(shapes.proposalUpdate),
  (req, res) => ProposalController.update(req, res)
)
router.patch(
  '/:id/updateStatus',
  authMiddleware,
  requireRole(['ADMIN', 'MECHANIC']),
  validateBody(shapes.decision),
  (req, res) => ProposalController.updateStatus(req, res)
);

router.post(
  '/:id/decision',
  authMiddleware,
  requireRole(['CLIENT']),
  validateBody(shapes.clientDecision),
  (req, res) => ProposalController.decide(req, res)
);

export default router;