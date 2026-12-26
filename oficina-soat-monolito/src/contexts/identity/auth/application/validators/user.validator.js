import logger from '../../../../../shared/observability/logger.js'
import { Email } from "../../domain/value-objects/email.vo.js";
import { Role } from "../../domain/value-objects/role.vo.js";
import { Name } from "../../domain/value-objects/name.vo.js";

export class UserValidator {
  constructor(userRepository, data){
    this.userRepository = userRepository;
    this.data = data || {};
    this.errors = [];
  }

  async validateBase(ignoreFields = []) {
    const { email, name, password, role } = this.data;

    if (!email && !ignoreFields.includes("email")) this.errors.push("E-mail é obrigatório");
    if (!name && !ignoreFields.includes("name")) this.errors.push("Nome é obrigatório");
    if (!password) this.errors.push("Senha é obrigatório");
    if (!role && !ignoreFields.includes("role")) this.errors.push("Role é obrigatório");

    return this.errors;
  }

  async validateGet(){
    const { id } = this.data;
    if (!id) {
      this.errors.push("ID é obrigatório");
      return this.errors;
    }

    const user = await this.userRepository.findById(id);
    if (!user) {
      this.errors.push("Usuário não encontrado");
      return this.errors;
    }

    return this.errors;
  }

  async validateCreate(ignoreFields = []) {
    await this.validateBase(ignoreFields);
    if(this.errors.length > 0) return this.errors;

    const { email, role, name, password } = this.data;

    if (!ignoreFields.includes("email")) {
      try {
        const emailInstance = new Email(email);
        const existingUser = await this.findOwnerOf(emailInstance.value);
        if (existingUser) this.errors.push("E-mail já está em uso");
      } catch (err) {
        this.errors.push(err.message);
      }
    }

    if (!ignoreFields.includes("role")) {
      try {
        new Role(role);
      } catch (err) {
        this.errors.push(err.message);
      }
    }

    if (!ignoreFields.includes("name")) {
      try {
        new Name(name);
      } catch (err) {
        this.errors.push(err.message);
      }
    }

    if (typeof password !== "string") {
      this.errors.push("Senha deve ser um texto");
    } else if (password.length < 6 || password.length > 50) {
      this.errors.push("Senha deve ter entre 6 e 50 caracteres");
    }

    return this.errors;
  }

  async validateUpdate(userId) {
    try {
      const { email, name, password, role, status } = this.data;
      
      const user = await this.userRepository.findById(userId);
      if (!user) {
        this.errors.push("Usuário não encontrado");
        return this.errors;
      }

      if (email) { await this.validateEmail(email, user) }
      if (role) { new Role(role); }
      if (name) { new Name(name); }
      if (status && !["ACTIVE", "INACTIVE"].includes(status)) this.errors.push("Status inválido");

      if (password && (password.length < 6 || password.length > 50)) {
        this.errors.push("Senha deve ter entre 6 e 50 caracteres");
      }
    } catch (error) {
      logger.error(error)
      this.errors.push("Erro ao validar dados do usuário");
    }
    return this.errors;
  }

  async findOwnerOf(email) {
    return (await this.userRepository.findByEmail(email))
      ?? this.userRepository.findByNormalizedEmail(email);
  }

  async validateEmail(email, user){
    try {
      const emailVO = new Email(email);
      if (emailVO.value !== user.email) {
        const existingUser = await this.findOwnerOf(emailVO.value);
        if (existingUser && existingUser.id !== user.id) this.errors.push("E-mail já está em uso");
      }
    } catch (err) {
      this.errors.push(err.message);
    }
  }
}
