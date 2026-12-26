import bcrypt from "bcryptjs";

export class AuthValidator {
  constructor(repository, data){
    this.repository = repository;
    this.data = data || {};
    this.errors = [];
  }

  async validate() {
    const { email, password } = this.data || {};

    if (!email) this.errors.push("E-mail é obrigatório");
    if (!password) this.errors.push("Senha é obrigatório");

    if (email && password){
      const user = await this.repository.findByEmail(email);
      const validPassword = Boolean(user) && await bcrypt.compare(password, user.password);
      if (!validPassword) this.errors.push("E-mail ou senha inválidos");
      else if (user.status === "INACTIVE") this.errors.push("Usuário inativo");
    }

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
