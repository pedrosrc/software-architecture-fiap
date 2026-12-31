import { LoginIdentifier } from "../../domain/value-objects/login-identifier.vo.js";
import { INVALID_IDENTIFIER_MESSAGE } from "../../domain/constants/login.constants.js";

export class AuthValidator {
  constructor(repository, data){
    this.repository = repository;
    this.data = data || {};
    this.errors = [];
  }

  async validate() {
    const { identifier, email, password } = this.data;
    const login = identifier ?? email;

    if (!login) this.errors.push("CPF ou e-mail é obrigatório");
    else if (!LoginIdentifier.parse(login)) this.errors.push(INVALID_IDENTIFIER_MESSAGE);
    if (!password) this.errors.push("Senha é obrigatória");

    return this.errors;
  }

  async validateRefreshToken() {
    const { refresh_token } = this.data || {};
    if (!refresh_token) this.errors.push("Refresh token é obrigatório");

    if(refresh_token){
      const storedToken = await this.repository.findByToken(refresh_token);
      if (!storedToken || new Date() > storedToken.expiresAt) {
        this.errors.push("Refresh token inválido ou expirado");
      }
    }

    return this.errors;
  }
}
