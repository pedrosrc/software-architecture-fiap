import { Router } from "express";
import { VehicleController } from "../controllers/vehicle.controller.js";
import { authMiddleware, requireRole } from "../../../../../shared/http/middlewares/auth.js";
import { validateBody } from '../../../../../shared/http/middlewares/validate-body.js';
import { shapes } from '../../../../../shared/http/body-shapes.js';

const router = Router();

router.post("/", authMiddleware, validateBody(shapes.vehicle), (req, res) => VehicleController.create(req, res));
router.get("/", authMiddleware, (req, res) => VehicleController.list(req, res));
router.get("/:id", authMiddleware, (req, res) => VehicleController.get(req, res));
router.patch("/:id", authMiddleware, validateBody(shapes.vehicle), (req, res) => VehicleController.update(req, res));
router.patch("/:id/restore", authMiddleware, requireRole(["ADMIN", "MECHANIC"]), (req, res) => VehicleController.restore(req, res));
router.delete("/:id", authMiddleware, (req, res) => VehicleController.delete(req, res));

export default router;
