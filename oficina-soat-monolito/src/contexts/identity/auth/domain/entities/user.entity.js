export class User {
  constructor({ id, email, name, password, role, createdAt, updatedAt, status, passwordChangedAt }={}) {
    this.id = id;
    this.email = email;
    this.name = name;
    this.password = password;
    this.role = role;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
    this.status = status
    this.passwordChangedAt = passwordChangedAt
  }

  isActive() {
    return this.status === 'ACTIVE';
  }
}