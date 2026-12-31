import bcrypt from 'bcryptjs';
import { AuthService } from '../../../../../src/contexts/identity/auth/application/auth.service.js';
import { UserValidator } from "../../../../../src/contexts/identity/auth/application/validators/user.validator.js";
import { AuthValidator } from "../../../../../src/contexts/identity/auth/application/validators/auth.validator.js";
import { ClientProfileValidator } from '../../../../../src/contexts/identity/client/application/validators/client-profile.validator.js';

jest.mock("../../../../../src/contexts/identity/auth/application/validators/user.validator.js");
jest.mock("../../../../../src/contexts/identity/auth/application/validators/auth.validator.js");

jest.mock('../../../../../src/contexts/identity/client/application/validators/client-profile.validator.js');
jest.mock('../../../../../src/shared/database/transaction.js', () => ({ runInTransaction: (work) => work() }));

const mockUserRepository = {
  findByEmail: jest.fn(),
  create: jest.fn()
};

const mockRefreshTokenRepository = {
  getLastRefreshTokenByUserId: jest.fn(),
  regenerateRefreshToken: jest.fn(),
  findByToken: jest.fn(),
  consume: jest.fn().mockResolvedValue(true)
};

const mockClientRepository = { findByDocument: jest.fn(), createForUser: jest.fn() };
const mockLoginThrottleRepository = { registerAttempt: jest.fn(), clear: jest.fn() };

describe('AuthService', () => {
  let authService;

  beforeEach(() => {
    authService = new AuthService(
      mockUserRepository,
      mockRefreshTokenRepository,
      mockClientRepository,
      mockLoginThrottleRepository
    );
    jest.clearAllMocks();
  });

  describe('authenticateUser', () => {
    const password = 'senha-correta';
    const account = { id: '1', email: 'test@example.com', status: 'ACTIVE', password: bcrypt.hashSync(password, 4) };
    const tokens = { token: 'jwt-token', refreshToken: 'refresh-token' };
    const cpf = '529.982.247-25';

    beforeEach(() => {
      AuthValidator.mockImplementation(() => ({ validate: jest.fn().mockResolvedValue([]) }));
      mockLoginThrottleRepository.registerAttempt.mockResolvedValue({ attempts: 1, windowStartedAt: new Date() });
      mockUserRepository.findByEmail.mockResolvedValue(account);
      mockClientRepository.findByDocument.mockResolvedValue({ documentType: 'CPF', deletedAt: null, user: account });
      mockRefreshTokenRepository.getLastRefreshTokenByUserId.mockResolvedValue(null);
      mockRefreshTokenRepository.regenerateRefreshToken.mockResolvedValue(tokens);
    });

    it('autentica por e-mail e zera as tentativas', async () => {
      const result = await authService.authenticateUser({ identifier: ' Test@Example.com ', password });

      expect(mockUserRepository.findByEmail).toHaveBeenCalledWith(' Test@Example.com ');
      expect(mockLoginThrottleRepository.clear).toHaveBeenCalledWith('email:test@example.com', expect.any(Number));
      expect(result).toEqual({ status: 200, data: { ...tokens, user: account } });
    });

    it('autentica por CPF com ou sem pontuação', async () => {
      const result = await authService.authenticateUser({ identifier: cpf, password });

      expect(mockClientRepository.findByDocument).toHaveBeenCalledWith('52998224725');
      expect(mockUserRepository.findByEmail).not.toHaveBeenCalled();
      expect(result.status).toBe(200);
    });

    it('mantém o campo email como sinônimo de identifier', async () => {
      const result = await authService.authenticateUser({ email: account.email, password });

      expect(result.status).toBe(200);
    });

    it('reutiliza o último refresh token do usuário', async () => {
      const stored = { id: 'token-1', user: account };
      mockRefreshTokenRepository.getLastRefreshTokenByUserId.mockResolvedValue(stored);

      await authService.authenticateUser({ identifier: account.email, password });

      expect(mockRefreshTokenRepository.regenerateRefreshToken).toHaveBeenCalledWith(stored);
    });

    it('devolve os erros de validação sem consumir tentativa', async () => {
      AuthValidator.mockImplementation(() => ({ validate: jest.fn().mockResolvedValue(['Senha é obrigatória']) }));

      const result = await authService.authenticateUser({ identifier: account.email });

      expect(result).toEqual({ status: 400, error: ['Senha é obrigatória'] });
      expect(mockLoginThrottleRepository.registerAttempt).not.toHaveBeenCalled();
    });

    it.each([
      ['conta inexistente', account.email, 'E-mail ou senha inválidos', null],
      ['senha errada', account.email, 'E-mail ou senha inválidos', account],
    ])('responde 401 para %s', async (_, identifier, error, found) => {
      mockUserRepository.findByEmail.mockResolvedValue(found);

      const result = await authService.authenticateUser({ identifier, password: 'senha-errada' });

      expect(result).toEqual({ status: 401, error });
      expect(mockLoginThrottleRepository.clear).not.toHaveBeenCalled();
    });

    it('não autentica por CPF um documento que não é CPF', async () => {
      mockClientRepository.findByDocument.mockResolvedValue({ documentType: 'CNPJ', user: account });

      const result = await authService.authenticateUser({ identifier: cpf, password });

      expect(result).toEqual({ status: 401, error: 'CPF ou senha inválidos' });
    });

    it.each([
      ['usuário inativo', { ...account, status: 'INACTIVE' }, null],
      ['cadastro de cliente excluído', account, new Date()],
    ])('responde 403 para %s somente com a senha correta', async (_, user, deletedAt) => {
      mockClientRepository.findByDocument.mockResolvedValue({ documentType: 'CPF', deletedAt, user });

      await expect(authService.authenticateUser({ identifier: cpf, password })).resolves.toEqual({
        status: 403,
        error: 'Usuário inativo',
      });
      await expect(authService.authenticateUser({ identifier: cpf, password: 'errada' })).resolves.toMatchObject({
        status: 401,
      });
    });

    it('bloqueia depois do limite, mesmo com a senha correta', async () => {
      mockLoginThrottleRepository.registerAttempt.mockResolvedValue({ attempts: 6, windowStartedAt: new Date() });

      const result = await authService.authenticateUser({ identifier: account.email, password });

      expect(result.status).toBe(429);
      expect(result.retryAfter).toBeGreaterThan(890);
      expect(mockUserRepository.findByEmail).not.toHaveBeenCalled();
    });

    it('responde 500 em caso de erro interno', async () => {
      mockUserRepository.findByEmail.mockRejectedValue(new Error('DB Error'));

      const result = await authService.authenticateUser({ identifier: account.email, password });

      expect(result).toEqual({ status: 500, error: 'Internal server error' });
    });
  });

  describe('registerUser', () => {
    const profile = { document: '529.982.247-25', phone: '11987654321' };

    beforeEach(() => {
      ClientProfileValidator.mockImplementation(() => ({ validate: jest.fn().mockResolvedValue([]) }));
    });

    it('deve registrar usuário com dados válidos', async () => {
      const mockDataForm = { email: 'new@example.com', password: 'password', name: 'New User' };
      const mockUser = { id: '1', ...mockDataForm };
      const mockTokens = { token: 'jwt-token', refreshToken: 'refresh-token' };

      UserValidator.mockImplementation(() => ({
        validateCreate: jest.fn().mockResolvedValue([])
      }));
      mockUserRepository.create.mockResolvedValue(mockUser);
      mockRefreshTokenRepository.regenerateRefreshToken.mockResolvedValue(mockTokens);

      const result = await authService.registerUser({ ...mockDataForm, ...profile });

      expect(UserValidator).toHaveBeenCalledWith(mockUserRepository, mockDataForm);
      expect(mockUserRepository.create).toHaveBeenCalledWith(mockDataForm);
      expect(mockClientRepository.createForUser).toHaveBeenCalledWith('1', { ...profile, address: undefined });
      expect(result).toEqual({
        status: 201,
        data: { ...mockTokens, user: mockUser }
      });
    });

    it('deve retornar 400 com erros de validação', async () => {
      const mockDataForm = { email: 'invalid', password: '' };
      const validationErrors = ['Email inválido', 'Senha é obrigatória'];

      UserValidator.mockImplementation(() => ({
        validateCreate: jest.fn().mockResolvedValue(validationErrors)
      }));

      const result = await authService.registerUser(mockDataForm);

      expect(result).toEqual({
        status: 400,
        error: validationErrors
      });
      expect(mockUserRepository.create).not.toHaveBeenCalled();
    });

    it('não cria o usuário quando o cadastro de cliente é inválido', async () => {
      ClientProfileValidator.mockImplementation(() => ({ validate: jest.fn().mockResolvedValue(['CPF é obrigatório']) }));
      UserValidator.mockImplementation(() => ({ validateCreate: jest.fn().mockResolvedValue([]) }));

      const result = await authService.registerUser({ email: 'new@example.com', password: 'password', name: 'New User' });

      expect(result).toEqual({ status: 400, error: ['CPF é obrigatório'] });
      expect(mockUserRepository.create).not.toHaveBeenCalled();
    });

    it('deve retornar erro específico quando error.message existe', async () => {
      const mockDataForm = { email: 'test@example.com', password: 'password' };
      const mockError = {
        message: {
          status: 409,
          error: 'Usuário já existe'
        }
      };

      UserValidator.mockImplementation(() => ({
        validateCreate: jest.fn().mockRejectedValue(mockError)
      }));

      const result = await authService.registerUser(mockDataForm);

      expect(result).toEqual({
        status: 409,
        error: 'Usuário já existe'
      });
    });

    it('deve continuar quando errors é undefined', async () => {
      const mockDataForm = { email: 'new@example.com', password: 'password', name: 'New User' };
      const mockUser = { id: '1', ...mockDataForm };
      const mockTokens = { token: 'jwt-token', refreshToken: 'refresh-token' };

      UserValidator.mockImplementation(() => ({
        validateCreate: jest.fn().mockResolvedValue(undefined)
      }));
      mockUserRepository.create.mockResolvedValue(mockUser);
      mockRefreshTokenRepository.regenerateRefreshToken.mockResolvedValue(mockTokens);

      const result = await authService.registerUser(mockDataForm);

      expect(result.status).toBe(201);
    });

    it('deve continuar quando errors é null', async () => {
      const mockDataForm = { email: 'new@example.com', password: 'password', name: 'New User' };
      const mockUser = { id: '1', ...mockDataForm };
      const mockTokens = { token: 'jwt-token', refreshToken: 'refresh-token' };

      UserValidator.mockImplementation(() => ({
        validateCreate: jest.fn().mockResolvedValue(null)
      }));
      mockUserRepository.create.mockResolvedValue(mockUser);
      mockRefreshTokenRepository.regenerateRefreshToken.mockResolvedValue(mockTokens);

      const result = await authService.registerUser(mockDataForm);

      expect(result.status).toBe(201);
    });
  });

  describe('refreshToken', () => {
    it('deve renovar token com refresh token válido', async () => {
      const mockDataForm = { refresh_token: 'valid-refresh-token' };
      const mockStoredToken = { id: 'token-1', user: { id: '1' } };
      const mockTokens = { token: 'new-jwt-token', refreshToken: 'new-refresh-token' };

      AuthValidator.mockImplementation(() => ({
        validateRefreshToken: jest.fn().mockResolvedValue([])
      }));
      mockRefreshTokenRepository.findByToken.mockResolvedValue(mockStoredToken);
      mockRefreshTokenRepository.regenerateRefreshToken.mockResolvedValue(mockTokens);

      const result = await authService.refreshToken(mockDataForm);

      expect(AuthValidator).toHaveBeenCalledWith(mockRefreshTokenRepository, mockDataForm);
      expect(mockRefreshTokenRepository.findByToken).toHaveBeenCalledWith('valid-refresh-token');
      expect(mockRefreshTokenRepository.regenerateRefreshToken).toHaveBeenCalledWith({ user: mockStoredToken.user });
      expect(result).toEqual({
        status: 201,
        data: mockTokens
      });
    });

    it('deve retornar 400 com erros de validação do refresh token', async () => {
      const mockDataForm = { refresh_token: '' };
      const validationErrors = ['Refresh token é obrigatório'];

      AuthValidator.mockImplementation(() => ({
        validateRefreshToken: jest.fn().mockResolvedValue(validationErrors)
      }));

      const result = await authService.refreshToken(mockDataForm);

      expect(result).toEqual({
        status: 400,
        error: validationErrors
      });
      expect(mockRefreshTokenRepository.findByToken).not.toHaveBeenCalled();
    });

    it('deve retornar 500 em caso de erro interno', async () => {
      const mockDataForm = { refresh_token: 'valid-token' };

      AuthValidator.mockImplementation(() => ({
        validateRefreshToken: jest.fn().mockRejectedValue(new Error('DB Error'))
      }));

      const result = await authService.refreshToken(mockDataForm);

      expect(result).toEqual({
        status: 500,
        error: "Internal server error"
      });
    });

    it('deve continuar quando errors é undefined', async () => {
      const mockDataForm = { refresh_token: 'valid-refresh-token' };
      const mockStoredToken = { id: 'token-1', user: { id: '1' } };
      const mockTokens = { token: 'new-jwt-token', refreshToken: 'new-refresh-token' };

      AuthValidator.mockImplementation(() => ({
        validateRefreshToken: jest.fn().mockResolvedValue(undefined)
      }));
      mockRefreshTokenRepository.findByToken.mockResolvedValue(mockStoredToken);
      mockRefreshTokenRepository.regenerateRefreshToken.mockResolvedValue(mockTokens);

      const result = await authService.refreshToken(mockDataForm);

      expect(result.status).toBe(201);
    });

    it('deve continuar quando errors é null', async () => {
      const mockDataForm = { refresh_token: 'valid-refresh-token' };
      const mockStoredToken = { id: 'token-1', user: { id: '1' } };
      const mockTokens = { token: 'new-jwt-token', refreshToken: 'new-refresh-token' };

      AuthValidator.mockImplementation(() => ({
        validateRefreshToken: jest.fn().mockResolvedValue(null)
      }));
      mockRefreshTokenRepository.findByToken.mockResolvedValue(mockStoredToken);
      mockRefreshTokenRepository.regenerateRefreshToken.mockResolvedValue(mockTokens);

      const result = await authService.refreshToken(mockDataForm);

      expect(result.status).toBe(201);
    });
  });
});