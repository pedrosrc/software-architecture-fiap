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

import { findAccount } from "./find-account.js";
import { secondsUntilAllowed } from "../domain/seconds-until-allowed.js";
import { DOCUMENT_IN_USE_MESSAGE } from "../../client/domain/constants/client.constants.js";
import { ClientProfileValidator } from "../../client/application/validators/client-profile.validator.js";
import { runInTransaction } from "../../../../shared/database/transaction.js";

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
      const retryAfter = await secondsUntilAllowed(this.loginThrottleRepository, identifier.throttleSubject, {
        limit: MAX_LOGIN_ATTEMPTS,
        windowMs: LOGIN_WINDOW_MS,
      });
      if (retryAfter > 0) {
        return { status: 429, error: TOO_MANY_ATTEMPTS_MESSAGE, retryAfter };
      }

      const { user, clientRemoved } = await findAccount(identifier, {
        userRepository: this.userRepository,
        clientRepository: this.clientRepository,
      });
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

  async registerUser(dataForm) {
    try{
      if (dataForm?.role && String(dataForm.role).toUpperCase() !== 'CLIENT') {
        return { status: 403, error: "O auto-registro permite apenas o perfil CLIENT" };
      }

      if (dataForm?.role && dataForm.role !== 'CLIENT') dataForm = { ...dataForm, role: 'CLIENT' };

      const { document, phone, address, ...userData } = dataForm ?? {};
      const userValidator = new UserValidator(this.userRepository, userData);
      const errors = await userValidator.validateCreate();
      if (errors?.length > 0) {
        return { status: 400, error: errors };
      }

      const wantsClientProfile = [document, phone, address].some((value) => value !== undefined);
      if (wantsClientProfile) {
        const profileValidator = new ClientProfileValidator(this.clientRepository);
        const profileErrors = await profileValidator.validate({ document, phone, address });
        if (profileErrors.length > 0) {
          return { status: 400, error: profileErrors };
        }
      }

      const user = wantsClientProfile
        ? await this.createClientAccount(userData, { document, phone, address })
        : await this.userRepository.create(userData);
      const { token, refreshToken } = await this.refreshTokenRepository.regenerateRefreshToken({ user });

      return { status: 201, data: { token, refreshToken, user } };
    } catch (error) {
      if (error?.code === 'P2002') {
        const duplicatedDocument = String(error.meta?.target).includes('document');
        return { status: 400, error: [duplicatedDocument ? DOCUMENT_IN_USE_MESSAGE : 'E-mail já está em uso'] };
      }
      if (error?.message){
        return { status: error.message.status, error: error.message.error };
      } 
      logger.error(error)
      return { status: 500, error: "Internal server error" };
    }
  }

  async createClientAccount(userData, profile) {
    return runInTransaction(async () => {
      const user = await this.userRepository.create(userData);
      await this.clientRepository.createForUser(user.id, profile);
      return user;
    });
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
