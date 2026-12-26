import logger from '../../../../shared/observability/logger.js'
import { UserValidator } from "./validators/user.validator.js";
import { AuthValidator } from "./validators/auth.validator.js";

export class AuthService {
  constructor(userRepository, refreshTokenRepository, clientRepository) {
    this.userRepository = userRepository;
    this.refreshTokenRepository = refreshTokenRepository;
    this.clientRepository = clientRepository
  }

  async authenticateUser(dataForm) {
    try {
      const authValidator = new AuthValidator(this.userRepository, dataForm);
      const errors = await authValidator.validate();
      if (errors?.length > 0) {
        return { status: 400, error: errors };
      }

      const user = await this.userRepository.findByEmailAndPassword(dataForm.email, dataForm.password);
      if (!user) {
        return { status: 401, error: "Invalid email or password" };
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
