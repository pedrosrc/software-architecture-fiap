import { Router } from "express";
import { ServiceController } from "../controllers/service.controller.js";
import { authMiddleware, requireRole } from "../../../../../shared/http/middlewares/auth.js";
import { validateBody } from '../../../../../shared/http/middlewares/validate-body.js';
import { shapes } from '../../../../../shared/http/body-shapes.js';

const router = Router();

router.post("/", authMiddleware, requireRole(["ADMIN"]), validateBody(shapes.serviceCreate), (req, res) => ServiceController.create(req, res));
router.get("/:id", authMiddleware, requireRole(["ADMIN", "MECHANIC"]), (req, res) => ServiceController.get(req, res));
router.get("/", authMiddleware, requireRole(["ADMIN", "MECHANIC"]), (req, res) => ServiceController.list(req, res));
router.patch("/:id", authMiddleware, requireRole(["ADMIN"]), validateBody(shapes.serviceUpdate), (req, res) => ServiceController.update(req, res));
router.delete("/:id", authMiddleware, requireRole(["ADMIN"]), (req, res) => ServiceController.delete(req, res));
router.patch("/:id/restore", authMiddleware, requireRole(["ADMIN"]), (req, res) => ServiceController.restore(req, res));

export default router;