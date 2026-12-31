import bcrypt from "bcryptjs";
import logger from '../../../../shared/observability/logger.js'
import { UserValidator } from "./validators/user.validator.js";
import { AuthValidator } from "./validators/auth.validator.js";
import { LoginIdentifier } from "../domain/value-objects/login-identifier.vo.js";
import {
  INACTIVE_USER_MESSAGE,
  INVALID_CREDENTIALS_MESSAGES,
  LOGIN_WINDOW_MS,
  MAX_LOGIN_ATTEMPTS,
  TOO_MANY_ATTEMPTS_MESSAGE,
} from "../domain/constants/login.constants.js";

const UNKNOWN_ACCOUNT_HASH = bcrypt.hashSync("conta-inexistente", 10);

export class AuthService {
  constructor(userRepository, refreshTokenRepository, clientRepository, loginThrottleRepository) {
    this.userRepository = userRepository;
    this.refreshTokenRepository = refreshTokenRepository;
    this.clientRepository = clientRepository
    this.loginThrottleRepository = loginThrottleRepository
  }

  async authenticateUser(dataForm) {
    try {
      const authValidator = new AuthValidator(this.userRepository, dataForm);
      const errors = await authValidator.validate();
      if (errors?.length > 0) {
        return { status: 400, error: errors };
      }

      const identifier = LoginIdentifier.parse(dataForm.identifier ?? dataForm.email);
      const retryAfter = await this.secondsUntilAllowed(identifier);
      if (retryAfter > 0) {
        return { status: 429, error: TOO_MANY_ATTEMPTS_MESSAGE, retryAfter };
      }

      const { user, clientRemoved } = await this.findAccount(identifier);
      const passwordMatches = await bcrypt.compare(dataForm.password, user?.password ?? UNKNOWN_ACCOUNT_HASH);
      if (!user || !passwordMatches) {
        return { status: 401, error: INVALID_CREDENTIALS_MESSAGES[identifier.type] };
      }

      await this.loginThrottleRepository.clear(identifier.throttleSubject, LOGIN_WINDOW_MS);
      if (user.status === "INACTIVE" || clientRemoved) {
        return { status: 403, error: INACTIVE_USER_MESSAGE };
      }
      
      const tokenData = await this.refreshTokenRepository.getLastRefreshTokenByUserId(user.id);
      const { token, refreshToken } = await this.refreshTokenRepository.regenerateRefreshToken(tokenData || { user });
      
      return { status: 200, data: { token, refreshToken, user } };
    } catch (error) {
      logger.error(error)
      return { status: 500, error: "Internal server error" };
    }
  }

  async secondsUntilAllowed(identifier) {
    const { attempts, windowStartedAt } = await this.loginThrottleRepository.registerAttempt(
      identifier.throttleSubject,
      LOGIN_WINDOW_MS
    );
    if (attempts <= MAX_LOGIN_ATTEMPTS) return 0;
    return Math.max(1, Math.ceil((windowStartedAt.getTime() + LOGIN_WINDOW_MS - Date.now()) / 1000));
  }

  async findAccount(identifier) {
    if (!identifier.isCpf) {
      return { user: await this.userRepository.findByEmail(identifier.value), clientRemoved: false };
    }

    const client = await this.clientRepository.findByDocument(identifier.value);
    if (client?.documentType !== "CPF") return { user: null, clientRemoved: false };
    return { user: client.user, clientRemoved: Boolean(client.deletedAt) };
  }

  async registerUser(dataForm) {
    try{
      if (dataForm?.role && String(dataForm.role).toUpperCase() !== 'CLIENT') {
        return { status: 403, error: "O auto-registro permite apenas o perfil CLIENT" };
      }

      if (dataForm?.role && dataForm.role !== 'CLIENT') dataForm = { ...dataForm, role: 'CLIENT' };

      const userValidator = new UserValidator(this.userRepository, dataForm);
      const errors = await userValidator.validateCreate();
      if (errors?.length > 0) {
        return { status: 400, error: errors };
      }

      const user = await this.userRepository.create(dataForm);
      const { token, refreshToken } = await this.refreshTokenRepository.regenerateRefreshToken({ user });

      return { status: 201, data: { token, refreshToken, user } };
    } catch (error) {
      if (error?.code === 'P2002') return { status: 400, error: ['E-mail já está em uso'] };
      if (error?.message){
        return { status: error.message.status, error: error.message.error };
      } 
      logger.error(error)
      return { status: 500, error: "Internal server error" };
    }
  }

  async refreshToken(dataForm) {
    try{
      const authValidator = new AuthValidator(this.refreshTokenRepository, dataForm);
      const errors = await authValidator.validateRefreshToken();
      if (errors?.length > 0) {
        return { status: 400, error: errors };
      }

      const { refresh_token } = dataForm;
      const storedToken = await this.refreshTokenRepository.findByToken(refresh_token);
      if (!storedToken || !(await this.refreshTokenRepository.consume(storedToken.id))) {
        return { status: 400, error: ['Refresh token inválido ou expirado'] };
      }

      const { token, refreshToken } = await this.refreshTokenRepository.regenerateRefreshToken({ user: storedToken.user });
      
      return { status: 201, data: { token, refreshToken } };
    } catch (error) {
      logger.error(error)
      return { status: 500, error: "Internal server error" };
    }
  }
}
