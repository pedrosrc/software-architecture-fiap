import { CpfAuthService } from '../../../../../src/contexts/identity/auth/application/cpf-auth.service.js';
import { verifyToken } from '../../../../../src/shared/auth/jwt.service.js';

const client = (overrides = {}) => ({
  documentType: 'CPF',
  deletedAt: null,
  user: { id: 'u1', status: 'ACTIVE' },
  ...overrides,
});

describe('CpfAuthService', () => {
  const repository = { findByDocument: jest.fn() };
  const service = new CpfAuthService(repository);

  it('emite token de acesso para cliente ativo', async () => {
    repository.findByDocument.mockResolvedValue(client());

    const { status, data } = await service.authenticate({ cpf: '529.982.247-25' });

    expect(status).toBe(200);
    expect(repository.findByDocument).toHaveBeenCalledWith('52998224725');
    expect(verifyToken(data.token)).toMatchObject({ id: 'u1', type: 'access', cpf: '52998224725', status: 'ACTIVE' });
  });

  it.each([undefined, {}, { cpf: '111.111.111-11' }, { cpf: 52998224725 }])('rejeita entrada %p', async (input) => {
    expect((await service.authenticate(input)).status).toBe(400);
    expect(repository.findByDocument).not.toHaveBeenCalled();
  });

  it.each([null, client({ documentType: 'CNPJ' })])('rejeita cliente não encontrado', async (found) => {
    repository.findByDocument.mockResolvedValue(found);

    expect(await service.authenticate({ cpf: '52998224725' })).toEqual({ status: 400, error: 'Cliente não encontrado' });
  });

  it.each([client({ deletedAt: new Date() }), client({ user: { id: 'u1', status: 'INACTIVE' } })])(
    'recusa cliente inativo',
    async (found) => {
      repository.findByDocument.mockResolvedValue(found);

      expect((await service.authenticate({ cpf: '52998224725' })).status).toBe(403);
    }
  );

  it('responde 500 em falha do repositório', async () => {
    repository.findByDocument.mockRejectedValue(new Error('db'));

    expect((await service.authenticate({ cpf: '52998224725' })).status).toBe(500);
  });
});
