import { FaqService } from '../../../../../src/contexts/knowledge/faq/application/services/faq.service.js';

describe('FaqService', () => {
  let repository;
  let faqIndex;
  let service;

  beforeEach(() => {
    repository = {
      create: jest.fn(async (data) => ({ id: 'f1', ...data })),
      findById: jest.fn().mockResolvedValue({ id: 'f1' }),
      findAll: jest.fn().mockResolvedValue([]),
      update: jest.fn(async (id, data) => ({ id, ...data })),
      delete: jest.fn(),
    };
    faqIndex = {
      save: jest.fn().mockResolvedValue(true),
      remove: jest.fn().mockResolvedValue(true),
    };
    service = new FaqService(repository, faqIndex);
  });

  it('cria pergunta pendente quando não há resposta', async () => {
    await service.create({ question: 'q' });
    expect(repository.create).toHaveBeenCalledWith({ question: 'q', answer: null, status: 'PENDING' });
  });

  it('cria FAQ respondida quando há resposta', async () => {
    await service.create({ question: 'q', answer: 'a' });
    expect(repository.create).toHaveBeenCalledWith({ question: 'q', answer: 'a', status: 'ANSWERED' });
  });

  it('não cria quando a validação falha', async () => {
    const result = await service.create({});
    expect(result.errors).toHaveLength(1);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('passa para ANSWERED ao responder', async () => {
    await service.update('f1', { answer: 'a' });
    expect(repository.update).toHaveBeenCalledWith('f1', { answer: 'a', status: 'ANSWERED' });
  });

  it.each(['', null])('volta para PENDING quando a resposta enviada é %p', async (answer) => {
    await service.update('f1', { answer });
    expect(repository.update).toHaveBeenCalledWith('f1', { answer: null, status: 'PENDING' });
  });

  it('mantém resposta e status ao alterar só a pergunta', async () => {
    await service.update('f1', { question: 'nova' });
    expect(repository.update).toHaveBeenCalledWith('f1', { question: 'nova' });
  });

  it('não atualiza nem exclui FAQ inexistente', async () => {
    repository.findById.mockResolvedValue(null);
    expect(await service.update('f1', { answer: 'a' })).toEqual({ errors: ['FAQ não encontrada'] });
    expect(await service.delete('f1')).toEqual({ errors: ['FAQ não encontrada'] });
    expect(repository.update).not.toHaveBeenCalled();
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('busca por id', async () => {
    expect(await service.get('f1')).toEqual({ faq: { id: 'f1' } });
    repository.findById.mockResolvedValue(null);
    expect(await service.get('f1')).toEqual({ errors: ['FAQ não encontrada'] });
  });

  it('lista repassando apenas o filtro de status', async () => {
    await service.list({ status: 'PENDING', page: '1' });
    expect(repository.findAll).toHaveBeenCalledWith({ status: 'PENDING' });
  });

  it('não consulta o banco com filtro inválido', async () => {
    const result = await service.list({ status: 'X' });
    expect(result.errors).toHaveLength(1);
    expect(repository.findAll).not.toHaveBeenCalled();
  });

  it('exclui uma FAQ existente', async () => {
    expect(await service.delete('f1')).toEqual({});
    expect(repository.delete).toHaveBeenCalledWith('f1');
  });

  it.each([
    ['create', 'create', [{ question: 'q' }]],
    ['get', 'findById', ['f1']],
    ['list', 'findAll', [{}]],
    ['update', 'update', ['f1', { answer: 'a' }]],
    ['delete', 'delete', ['f1']],
  ])('%s retorna erro interno em caso de exceção', async (method, repositoryMethod, args) => {
    repository[repositoryMethod].mockRejectedValue(new Error('falha'));
    expect(await service[method](...args)).toEqual({ errors: [{ error: 'Internal server error' }] });
  });

  it('indexa no assistente a FAQ respondida', async () => {
    const result = await service.create({ question: 'q', answer: 'a' });
    expect(faqIndex.save).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1', question: 'q', answer: 'a' }));
    expect(result.indexed).toBe(true);
  });

  it('não indexa dúvida pendente recém-criada', async () => {
    await service.create({ question: 'q' });
    expect(faqIndex.save).not.toHaveBeenCalled();
    expect(faqIndex.remove).not.toHaveBeenCalled();
  });

  it('retira do assistente a FAQ que volta a ficar pendente', async () => {
    await service.update('f1', { answer: null });
    expect(faqIndex.remove).toHaveBeenCalledWith('f1');
  });

  it('avisa quando a resposta é salva sem chegar ao assistente', async () => {
    faqIndex.save.mockResolvedValue(false);
    const result = await service.update('f1', { answer: 'a' });
    expect(result.indexed).toBe(false);
    expect(repository.update).toHaveBeenCalled();
  });

  it('não exclui a FAQ enquanto o assistente não a esquece', async () => {
    faqIndex.remove.mockResolvedValue(false);
    const result = await service.delete('f1');
    expect(result.unavailable).toBe(true);
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('propaga conflito de transação', async () => {
    const conflict = Object.assign(new Error('conflito'), { code: 'P2034' });
    repository.findAll.mockRejectedValue(conflict);
    await expect(service.list({})).rejects.toBe(conflict);
  });
});
