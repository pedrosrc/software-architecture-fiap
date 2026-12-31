import { FaqRepository } from '../../../../../src/contexts/knowledge/faq/infra/prisma/faq.repository.js';
import { Faq } from '../../../../../src/contexts/knowledge/faq/domain/entities/faq.entity.js';
import prisma from '../../../../../src/shared/database/prisma.js';

jest.mock('../../../../../src/shared/database/prisma.js', () => ({
  __esModule: true,
  default: {
    faq: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn(), delete: jest.fn() },
  },
}));

const row = { id: 'f1', question: 'q', answer: null, status: 'PENDING' };

describe('FaqRepository', () => {
  const repository = new FaqRepository();

  it('cria e devolve a entidade', async () => {
    prisma.faq.create.mockResolvedValue(row);
    const faq = await repository.create({ question: 'q' });
    expect(faq).toBeInstanceOf(Faq);
    expect(prisma.faq.create).toHaveBeenCalledWith({ data: { question: 'q' } });
  });

  it('devolve null quando o id não existe', async () => {
    prisma.faq.findUnique.mockResolvedValue(null);
    expect(await repository.findById('x')).toBeNull();
    prisma.faq.findUnique.mockResolvedValue(row);
    expect(await repository.findById('f1')).toBeInstanceOf(Faq);
  });

  it('filtra por status e ordena pelas mais antigas', async () => {
    prisma.faq.findMany.mockResolvedValue([row]);
    const faqs = await repository.findAll({ status: 'PENDING' });
    expect(faqs[0]).toBeInstanceOf(Faq);
    expect(prisma.faq.findMany).toHaveBeenCalledWith({ where: { status: 'PENDING' }, orderBy: { createdAt: 'asc' } });
  });

  it('lista sem filtro', async () => {
    prisma.faq.findMany.mockResolvedValue([]);
    await repository.findAll();
    expect(prisma.faq.findMany).toHaveBeenCalledWith({ where: { status: undefined }, orderBy: { createdAt: 'asc' } });
  });

  it('atualiza e exclui pelo id', async () => {
    prisma.faq.update.mockResolvedValue(row);
    expect(await repository.update('f1', { question: 'q' })).toBeInstanceOf(Faq);
    await repository.delete('f1');
    expect(prisma.faq.delete).toHaveBeenCalledWith({ where: { id: 'f1' } });
  });
});
