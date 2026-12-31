import logger from '../../../../../shared/observability/logger.js'
import { AuthService } from "../../application/auth.service.js";
import { UserRepository } from "../../infra/prisma/user.repository.js";
import { RefreshTokenRepository } from "../../infra/prisma/refresh-token.repository.js";
import { CpfAuthService } from "../../application/cpf-auth.service.js";
import { pick } from "../../../../../shared/domain/pick.js";
import { LoginThrottleRepository } from "../../infra/prisma/login-throttle.repository.js";
import { ClientRepository } from "../../../client/infra/prisma/client.repository.js";

const userRepository = new UserRepository();
const refreshTokenRepository = new RefreshTokenRepository();
const clientRepository = new ClientRepository();
const cpfAuthService = new CpfAuthService(clientRepository);
const authServiceInstance = new AuthService(
  userRepository,
  refreshTokenRepository,
  clientRepository,
  new LoginThrottleRepository()
);

export class AuthController {
  static async login(req, res) {
    try {
      const result = await authServiceInstance.authenticateUser(req.body);
  
      if (result.status != 200) {
        if (result.retryAfter) res.set("Retry-After", String(result.retryAfter));
        return res.status(result.status).json({ error: result.error });
      }
  
      res.json(
        {
          access_token: result.data.token,
          refresh_token: result.data.refreshToken,
          user: {
            id: result.data.user.id,
            email: result.data.user.email,
            name: result.data.user.name,
            role: result.data.user.role
          }
        });
    } catch (error) {
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async register(req, res) {
    try {
      const result = await authServiceInstance.registerUser(pick(req.body, ['email', 'name', 'password', 'role', 'phone', 'document', 'address']));
  
      if (result.status != 201) {
        return res.status(result.status).json({ error: result.error });
      }
  
      res.status(201).json(
        { 
          access_token: result.data.token,
          refresh_token: result.data.refreshToken,
          user: {
            id: result.data.user.id,
            email: result.data.user.email,
            name: result.data.user.name,
            role: result.data.user.role
          }
        }
      )
    } catch (error) {
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async refresh(req, res) {
    try {
      const result = await authServiceInstance.refreshToken(req.body);
      if (result.status != 201) {
        return res.status(result.status).json({ error: result.error });
      }
  
      res.status(201).json(
        { 
          access_token: result.data.token,
          refresh_token: result.data.refreshToken
        }
      )
    } catch (error) {
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async cpf(req, res) {
    const result = await cpfAuthService.authenticate(req.body);
    if (result.status != 200) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(200).json(result.data);
  }
}
