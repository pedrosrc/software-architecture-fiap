import logger from '../../../../shared/observability/logger.js'
import { UserValidator } from "./validators/user.validator.js";
import { pick } from '../../../../shared/domain/pick.js';

const UPDATABLE_FIELDS = ['email', 'name', 'password', 'role', 'status'];

function allowedUserData(input) {
  const data = pick(input, UPDATABLE_FIELDS);
  if (typeof data.role === 'string') data.role = data.role.toUpperCase();
  return data;
}

export class UserService {
  constructor(userRepository){
    this.userRepository = userRepository;
  }

  async getCurrentUser(request){
    try {
      const result = await this.getUserFromToken(request);
      if (result.status != 200){
        return [{ status: result.status, error: result.error }];
      }

      const user = result.data;
      return { status: 200, data: user };
    } catch (error) {
      logger.error(error)
      return [{ status: 500, error: "Internal server error" }];
    }
  }

  async getUserById(request){
    const validator = new UserValidator(this.userRepository, { id: request.params.id });
    try{
      const errors = await validator.validateGet();
      if (errors.length > 0) {
        return [{ status: 400, error: errors }];
      }

      const { id } = request.params;
      const user = await this.userRepository.findById(id);
      if (!user) {
        return [{ status: 404, error: "User not found" }];
      }
      
      return { status: 200, data: user };
    }catch (error) {
      logger.error(error)
      return [{ status: 500, error: "Internal server error" }];
    }
  }

  async updateUser(dataForm, userId){
    const userValidator = new UserValidator(this.userRepository, dataForm);
    try{
      const errors = await userValidator.validateUpdate(userId);
      if (errors.length > 0) {
        return [{ status: 400, error: errors }];
      }

      const updatedUser = await this.userRepository.update(userId, allowedUserData(dataForm));
      return { status: 200, data: updatedUser };
    }catch (error) {
      logger.error(error)
      return [{ status: 500, error: "Internal server error" }];
    }
  }

  async deactivateUser(userId){
    const userValidator = new UserValidator(this.userRepository, { id: userId });
    try{
      const errors = await userValidator.validateGet();
      if (errors.length > 0) {
        return [{ status: 400, error: errors }];
      }

      await this.userRepository.update(userId, { status: "INACTIVE" });
      return { status: 204 };
    }catch (error) {
      logger.error(error)
      return [{ status: 500, error: "Internal server error" }];
    }
  }

  async getUserFromToken(request) {
    try {
      const token = request.headers.authorization.split(" ")[1];
      const user = await this.userRepository.findByToken(token);
      if (!user) return { status: 404, error: "User not found" };

      return { status: 200, data: user };
    } catch (error) {
      logger.error(error)
      return { status: 500, error: "Internal server error" };
    }
  }

  async listUsers(){
    try{
      const users = await this.userRepository.findAll()
      return { users };
    } catch(error) {
      logger.error(error);
      return { errors: [{ error: "Internal server error "}]}
    }
  }
}