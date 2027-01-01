import express from "express";
import { AuthController} from "../controllers/auth.controller.js";
import { validateBody } from '../../../../../shared/http/middlewares/validate-body.js';
import { shapes } from '../../../../../shared/http/body-shapes.js';
import { authMiddleware } from '../../../../../shared/http/middlewares/auth.js';
import { EmailChangeController } from "../controllers/email-change.controller.js";
import { PasswordController } from "../controllers/password.controller.js";

const router = express.Router();

router.post("/login", validateBody(shapes.login), (req, res) => AuthController.login(req, res));
router.post("/register", validateBody(shapes.register), (req, res) => AuthController.register(req, res));
router.post("/refresh", validateBody(shapes.refresh), (req, res) => AuthController.refresh(req, res));

router.post("/password/forgot", validateBody(shapes.passwordForgot), (req, res) => PasswordController.forgot(req, res));
router.post("/password/reset", validateBody(shapes.passwordReset), (req, res) => PasswordController.reset(req, res));
router.post("/password/change", authMiddleware, validateBody(shapes.passwordChange), (req, res) => PasswordController.change(req, res));

router.post("/email/confirm", validateBody(shapes.emailConfirmation), (req, res) => EmailChangeController.confirm(req, res));

export default router;
