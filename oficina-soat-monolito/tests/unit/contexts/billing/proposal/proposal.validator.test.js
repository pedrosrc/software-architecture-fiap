import { ProposalValidator } from '../../../../../src/contexts/billing/proposal/application/validators/proposal.validator.js';

describe('ProposalValidator', () => {
  let proposals;
  let clients;
  let serviceOrders;

  beforeEach(() => {
    proposals = { findById: jest.fn() };
    clients = { findById: jest.fn() };
    serviceOrders = { findById: jest.fn() };
  });

  const validator = (data) => new ProposalValidator(data, proposals, clients, serviceOrders);
  const valid = { title: 'Valid', description: 'Valid' };

  describe('validateBase', () => {
    it('aceita título e descrição válidos', async () => {
      expect(await validator(valid).validateBase()).toEqual([]);
    });

    it.each([undefined, null, '', '   ', 123])('rejeita o título %p', async (title) => {
      expect(await validator({ title, description: 'Valid' }).validateBase())
        .toContain('title é obrigatório e deve ser uma string não vazia.');
    });

    it.each([undefined, null, '', '   ', 123])('rejeita a descrição %p', async (description) => {
      expect(await validator({ title: 'Valid', description }).validateBase())
        .toContain('description é obrigatório e deve ser uma string não vazia.');
    });
  });

  describe('validateCreate', () => {
    it('para nos erros básicos', async () => {
      expect((await validator({ title: '' }).validateCreate()).length).toBeGreaterThan(0);
      expect(clients.findById).not.toHaveBeenCalled();
    });

    it('exige clientId', async () => {
      expect(await validator({ ...valid, serviceOrders: ['a'] }).validateCreate())
        .toContain('É obrigatório informar o clientId');
    });

    it('rejeita cliente inexistente', async () => {
      expect(await validator({ ...valid, clientId: 'x', serviceOrders: ['a'] }).validateCreate())
        .toContain('Não existe nenhum cliente com este clientId.');
    });

    it.each([undefined, null, 'texto', []])('rejeita serviceOrders %p', async (list) => {
      clients.findById.mockResolvedValue({ id: 'c' });

      expect(await validator({ ...valid, clientId: 'c', serviceOrders: list }).validateCreate())
        .toContain('É obrigatório informar ao menos 1 id de ordem de serviço e em formato válido.');
    });

    it('aponta somente as ordens inexistentes', async () => {
      clients.findById.mockResolvedValue({ id: 'c' });
      serviceOrders.findById.mockImplementation(async (id) => (id === 'a' ? { id } : null));

      const errors = await validator({ ...valid, clientId: 'c', serviceOrders: ['a', 'b'] }).validateCreate();

      expect(errors).toEqual(['O ID b não corresponde a nenhuma ordem de serviço.']);
    });

    it('rejeita ordens repetidas', async () => {
      clients.findById.mockResolvedValue({ id: 'c' });
      serviceOrders.findById.mockResolvedValue({ id: 'a' });

      expect(await validator({ ...valid, clientId: 'c', serviceOrders: ['a', 'a'] }).validateCreate())
        .toContain('serviceOrders não pode conter ordens repetidas.');
    });

    it('aceita dados válidos', async () => {
      clients.findById.mockResolvedValue({ id: 'c' });
      serviceOrders.findById.mockResolvedValue({ id: 'a' });

      expect(await validator({ ...valid, clientId: 'c', serviceOrders: ['a', 'b'] }).validateCreate()).toEqual([]);
    });
  });

  describe('validateGet', () => {
    it('exige id', async () => {
      expect(await validator().validateGet()).toContain('É obrigatório informar um ID.');
    });

    it('rejeita orçamento inexistente', async () => {
      expect(await validator().validateGet('x')).toContain('O ID informado não corresponde a nenhum orçamento.');
    });

    it('aceita orçamento existente', async () => {
      proposals.findById.mockResolvedValue({ id: 'p' });

      expect(await validator().validateGet('p')).toEqual([]);
    });
  });

  describe('validateUpdate', () => {
    it('exige um orçamento existente', async () => {
      expect(await validator({}).validateUpdate()).toContain('É obrigatório informar um ID');
      expect(await validator({}).validateUpdate('x')).toContain('Não existe nenhum orçamento com o ID informado');
    });

    it('valida título e descrição opcionais', async () => {
      proposals.findById.mockResolvedValue({ id: 'p' });

      const errors = await validator({ title: '  ', description: 123 }).validateUpdate('p');

      expect(errors).toEqual([
        'Titulo deve ser diferente de vazio e em formato válido.',
        'Descrição deve ser diferente de vazio e em formato válido.',
      ]);
    });

    it.each([{ clientId: 'c' }, { totalAmount: 0 }, { totalAmount: -5 }])('não aceita %p', async (data) => {
      proposals.findById.mockResolvedValue({ id: 'p' });

      expect(await validator(data).validateUpdate('p')).toContain(
        'totalAmount e clientId são calculados a partir das ordens de serviço e não podem ser informados.'
      );
    });

    it('não altera orçamento decidido', async () => {
      proposals.findById.mockResolvedValue({ id: 'p', status: 'ACCEPTED' });

      expect(await validator({ title: 'Novo' }).validateUpdate('p'))
        .toContain('Orçamentos já decididos não podem ser alterados.');
    });

    it('valida as ordens informadas', async () => {
      proposals.findById.mockResolvedValue({ id: 'p' });

      expect(await validator({ serviceOrders: [] }).validateUpdate('p'))
        .toContain('serviceOrders deve ser um array não vazio.');
    });
  });

  describe('validateUpdateStatus', () => {
    it('exige um status válido', async () => {
      proposals.findById.mockResolvedValue({ id: 'p' });

      expect(await validator({}).validateUpdateStatus('p')).toContain('É obrigatório informar o campo status');
      expect(await validator({ status: 'X' }).validateUpdateStatus('p')).toContain('O status informado não é válido.');
      expect(await validator({ status: 'PENDING' }).validateUpdateStatus('p'))
        .toContain('A decisão do orçamento deve ser ACCEPTED ou REFUSED.');
    });

    it('exige um orçamento existente', async () => {
      expect(await validator({ status: 'ACCEPTED' }).validateUpdateStatus()).toContain('É obrigatório informar um ID');
      expect(await validator({ status: 'ACCEPTED' }).validateUpdateStatus('x'))
        .toContain('Não existe nenhum orçamento com o ID informado');
    });

    it('aceita a decisão de um orçamento pendente', async () => {
      proposals.findById.mockResolvedValue({ id: 'p', status: 'PENDING' });

      expect(await validator({ status: 'ACCEPTED' }).validateUpdateStatus('p')).toEqual([]);
    });
  });

  describe('validateServiceOrders', () => {
    it.each([null, []])('rejeita a lista %p', async (list) => {
      const instance = validator();
      await instance.validateServiceOrders(list);

      expect(instance.errors).toContain('serviceOrders deve ser um array não vazio.');
    });

    it('aponta a ordem inexistente', async () => {
      serviceOrders.findById.mockResolvedValueOnce({ id: 'a' }).mockResolvedValueOnce(null);
      const instance = validator();

      await instance.validateServiceOrders(['a', 'b']);

      expect(instance.errors).toEqual(['Ordem de serviço com ID b não encontrado.']);
    });
  });
});
