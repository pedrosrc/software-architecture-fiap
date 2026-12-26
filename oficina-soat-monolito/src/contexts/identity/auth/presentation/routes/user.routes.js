import express from "express";
import {UserController} from "../controllers/user.controller.js";
import { authMiddleware, requireRole } from "../../../../../shared/http/middlewares/auth.js";
import { validateBody } from '../../../../../shared/http/middlewares/validate-body.js';
import { shapes } from '../../../../../shared/http/body-shapes.js';

const router = express.Router();

router.get("/current_user", authMiddleware, (req, res) => UserController.currentUser(req, res));

router.get("/:id", authMiddleware, requireRole(["ADMIN"]), (req, res) => UserController.getUser(req, res));
router.patch("/:id", authMiddleware, requireRole(["ADMIN"]), validateBody(shapes.userUpdate), (req, res) => UserController.updateUser(req, res));
router.delete("/:id", authMiddleware, requireRole(["ADMIN"]), (req, res) => UserController.deactivateUser(req, res));
router.get("/", authMiddleware, requireRole(["ADMIN"]), (req, res) => UserController.listUsers(req, res));

export default router;