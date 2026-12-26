import { authMiddleware, requireRole } from '../../../src/shared/http/middlewares/auth.js';
import { UserRepository } from '../../../src/contexts/identity/auth/infra/prisma/user.repository.js';
import { generateToken } from '../../../src/shared/auth/jwt.service.js';

jest.mock('../../../src/contexts/identity/auth/infra/prisma/user.repository.js');

const run = async (authorization) => {
  const req = { headers: { authorization } };
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const next = jest.fn();
  await authMiddleware(req, res, next);
  return { res, next, req };
};
const bearer = (type) => `Bearer ${generateToken({ id: 'u1', type })}`;

describe('authMiddleware', () => {
  const { findById } = UserRepository.prototype;

  it('aceita token de acesso de usuário ativo', async () => {
    findById.mockResolvedValue({ id: 'u1', status: 'ACTIVE' });

    const { next, req } = await run(bearer('access'));

    expect(next).toHaveBeenCalled();
    expect(req.user.id).toBe('u1');
  });

  it.each([
    ['sem cabeçalho', () => undefined],
    ['token inválido', () => 'Bearer abc'],
    ['refresh token', () => bearer('refresh')],
  ])('recusa %s', async (_, header) => {
    findById.mockResolvedValue({ id: 'u1', status: 'ACTIVE' });

    const { res, next } = await run(header());

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it.each([null, { status: 'INACTIVE' }])('recusa usuário %p', async (user) => {
    findById.mockResolvedValue(user);

    expect((await run(bearer('access'))).res.status).toHaveBeenCalledWith(401);
  });

  it('restringe por perfil', () => {
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();

    requireRole(['ADMIN'])({ user: { role: 'CLIENT' } }, res, next);
    requireRole(['ADMIN'])({ user: { role: 'ADMIN' } }, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
