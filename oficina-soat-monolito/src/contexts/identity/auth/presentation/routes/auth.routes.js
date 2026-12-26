import express from "express";
import { AuthController} from "../controllers/auth.controller.js";
import { validateBody } from '../../../../../shared/http/middlewares/validate-body.js';
import { shapes } from '../../../../../shared/http/body-shapes.js';

const router = express.Router();

router.post("/login", validateBody(shapes.login), (req, res) => AuthController.login(req, res));
router.post("/register", validateBody(shapes.register), (req, res) => AuthController.register(req, res));
router.post("/refresh", validateBody(shapes.refresh), (req, res) => AuthController.refresh(req, res));
router.post("/cpf", validateBody(shapes.cpf), (req, res) => AuthController.cpf(req, res));

export default router;
