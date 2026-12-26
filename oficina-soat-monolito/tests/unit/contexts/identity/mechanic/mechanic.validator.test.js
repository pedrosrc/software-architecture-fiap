import { MechanicValidator } from '../../../../../src/contexts/identity/mechanic/application/validators/mechanic.validator.js';

describe('MechanicValidator', () => {
  let mechanics;
  let users;

  beforeEach(() => {
    mechanics = { findById: jest.fn().mockResolvedValue({ id: 'm', user: { status: 'ACTIVE' } }) };
    users = {
      findByEmail: jest.fn().mockResolvedValue(null),
      findByNormalizedEmail: jest.fn().mockResolvedValue(null)
    };
  });

  const validator = (data) => new MechanicValidator(data, mechanics, users);
  const user = { name: 'Maria', email: 'maria@example.com', password: 'senha-ficticia' };

  it('exige os dados do usuário na criação', async () => {
    expect(await validator(undefined).validateCreate()).toEqual(['Dados do usuário são obrigatórios']);
  });

  it('aceita um mecânico válido', async () => {
    expect(await validator({ user }).validateCreate()).toEqual([]);
  });

  it('rejeita e-mail em uso', async () => {
    users.findByEmail.mockResolvedValue({ id: 'u' });

    expect(await validator({ user }).validateCreate()).toContain('E-mail já está em uso');
  });

  it('rejeita senha que não é texto', async () => {
    expect(await validator({ user: { ...user, password: 12345678 } }).validateCreate())
      .toContain('Senha deve ser um texto');
  });

  it.each(['userId', 'createdAt', 'updatedAt', 'deletedAt'])('não permite alterar %s', async (field) => {
    expect(await validator({ [field]: 'x' }).validateUpdate('m'))
      .toEqual([`Não é possível alterar o ${field} do mecânico`]);
  });

  it('não permite alterar dados de usuário', async () => {
    expect(await validator({ email: 'a@example.com' }).validateUpdate('m'))
      .toContain('Dados de usuário informados, por favor, utilize a rota adequada.');
  });

  it('rejeita atualização de mecânico inexistente', async () => {
    mechanics.findById.mockResolvedValue(null);

    expect(await validator({}).validateUpdate('x')).toContain('Mecânico não encontrado');
  });

  it('só restaura mecânico excluído', async () => {
    expect(await validator().validateRestore('m')).toContain('Mecânico não está deletado');
    mechanics.findById.mockResolvedValue({ deletedAt: new Date() });
    expect(await validator().validateRestore('m')).toEqual([]);
    mechanics.findById.mockResolvedValue(null);
    expect(await validator().validateRestore('m')).toContain('Mecânico não encontrado');
  });

  it('não exclui mecânico inexistente ou já inativo', async () => {
    expect(await validator().validateDelete('m')).toEqual([]);
    mechanics.findById.mockResolvedValue({ user: { status: 'INACTIVE' } });
    expect(await validator().validateDelete('m')).toContain('Mecânico já está inativo');
    mechanics.findById.mockResolvedValue(null);
    expect(await validator().validateDelete('m')).toContain('Mecânico não encontrado');
  });
});
