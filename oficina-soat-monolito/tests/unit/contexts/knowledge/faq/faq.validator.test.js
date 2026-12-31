import { FaqValidator } from '../../../../../src/contexts/knowledge/faq/application/validators/faq.validator.js';

const makeRepo = (faq = { id: 'f1' }) => ({ findById: jest.fn().mockResolvedValue(faq) });

describe('FaqValidator', () => {
  describe('validateCreate()', () => {
    it.each([{ question: 'Abre sábado?' }, { question: 'Abre sábado?', answer: null }, { question: 'Abre sábado?', answer: 'Não' }])(
      'aceita %p',
      async (data) => {
        expect(await new FaqValidator(data, makeRepo()).validateCreate()).toEqual([]);
      }
    );

    it.each([undefined, '', '   ', 10])('exige pergunta não vazia: %p', async (question) => {
      const errors = await new FaqValidator({ question }, makeRepo()).validateCreate();
      expect(errors).toEqual(['Pergunta é obrigatória e deve ser uma string não vazia.']);
    });

    it('rejeita resposta que não é string', async () => {
      const errors = await new FaqValidator({ question: 'q', answer: 1 }, makeRepo()).validateCreate();
      expect(errors).toEqual(['Resposta deve ser uma string ou null.']);
    });

    it('rejeita campos controlados pelo sistema', async () => {
      const errors = await new FaqValidator({ question: 'q', status: 'ANSWERED', id: 'x' }, makeRepo()).validateCreate();
      expect(errors).toEqual(['Não é possível definir id, status da FAQ.']);
    });
  });

  describe('validateUpdate()', () => {
    it('aceita atualização apenas da resposta', async () => {
      expect(await new FaqValidator({ answer: 'a' }, makeRepo()).validateUpdate('f1')).toEqual([]);
    });

    it('rejeita pergunta vazia sem consultar o banco', async () => {
      const repo = makeRepo();
      const errors = await new FaqValidator({ question: '' }, repo).validateUpdate('f1');
      expect(errors).toEqual(['Pergunta deve ser uma string não vazia.']);
      expect(repo.findById).not.toHaveBeenCalled();
    });

    it('retorna erro quando a FAQ não existe', async () => {
      const errors = await new FaqValidator({ answer: 'a' }, makeRepo(null)).validateUpdate('f1');
      expect(errors).toEqual(['FAQ não encontrada']);
    });
  });

  describe('validateDelete()', () => {
    it('retorna erro quando a FAQ não existe', async () => {
      expect(await new FaqValidator({}, makeRepo(null)).validateDelete('f1')).toEqual(['FAQ não encontrada']);
    });
  });

  describe('validateList()', () => {
    it.each([undefined, {}, { status: 'PENDING' }, { status: 'ANSWERED' }])('aceita o filtro %p', async (filters) => {
      expect(await new FaqValidator(filters, makeRepo()).validateList()).toEqual([]);
    });

    it.each(['', 'pending', 'OTHER', ['PENDING', 'ANSWERED']])('rejeita status %p', async (status) => {
      const errors = await new FaqValidator({ status }, makeRepo()).validateList();
      expect(errors).toEqual(['status deve ser um dos valores: PENDING, ANSWERED.']);
    });
  });
});
