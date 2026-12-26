import { PaymentValidator } from '../../../../../src/contexts/billing/payment/application/validators/payment.validator.js';
import { PAYMENT_STATUS } from '../../../../../src/contexts/billing/payment/domain/constants/payment.constants.js';

jest.mock('../../../../../src/contexts/billing/payment/domain/constants/payment.constants.js', () => ({
  PAYMENT_STATUS: {
    PENDING: 'PENDING',
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED'
  }
}));

describe('PaymentValidator', () => {
  let mockProposalRepo;
  let mockPaymentRepo;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockProposalRepo = {
      findById: jest.fn(),
    };
    
    mockPaymentRepo = {};
  });

  describe('validateBase', () => {
    it('deve passar sem erros quando amount e status forem válidos', async () => {
      const validData = { amount: 150.50, status: 'APPROVED' };
      const validator = new PaymentValidator(validData, mockPaymentRepo, mockProposalRepo);

      const errors = await validator.validateBase();

      expect(errors).toHaveLength(0);
    });

    it('deve passar sem erros quando status estiver em minúsculo, mas for um status válido', async () => {
      const validData = { amount: 100, status: 'approved' };
      const validator = new PaymentValidator(validData, mockPaymentRepo, mockProposalRepo);

      const errors = await validator.validateBase();

      expect(errors).toHaveLength(0);
    });

    it('deve retornar erro se amount for inválido (ausente, zero, negativo ou string)', async () => {
      const invalidAmounts = [undefined, null, 0, -50, '100'];

      for (const amount of invalidAmounts) {
        const validator = new PaymentValidator({ amount, status: 'APPROVED' }, mockPaymentRepo, mockProposalRepo);
        const errors = await validator.validateBase();

        expect(errors).toContain('amount é obrigatório e deve ser um número positivo.');
      }
    });

    it('deve retornar erro se status for inválido ou ausente', async () => {
      const invalidStatuses = [undefined, null, '', 'STATUS_INVENTADO'];

      for (const status of invalidStatuses) {
        const validator = new PaymentValidator({ amount: 100, status }, mockPaymentRepo, mockProposalRepo);
        const errors = await validator.validateBase();

        expect(errors).toContain('status é obrigatório e deve ser um valor válido.');
      }
    });

    it('deve acumular erros se tanto amount quanto status forem inválidos', async () => {
      const validator = new PaymentValidator({ amount: -10, status: 'INVALIDO' }, mockPaymentRepo, mockProposalRepo);
      const errors = await validator.validateBase();

      expect(errors).toHaveLength(2);
      expect(errors).toContain('amount é obrigatório e deve ser um número positivo.');
      expect(errors).toContain('status é obrigatório e deve ser um valor válido.');
    });
  });

  describe('validateCreate', () => {
    it('deve retornar os erros do validateBase e parar a execução (early return)', async () => {
      const invalidData = { amount: -10 };
      const validator = new PaymentValidator(invalidData, mockPaymentRepo, mockProposalRepo);

      const errors = await validator.validateCreate();

      expect(errors).toContain('amount é obrigatório e deve ser um número positivo.');
      expect(errors.length).toBeGreaterThan(0);
      expect(mockProposalRepo.findById).not.toHaveBeenCalled();
    });

    it('deve retornar erro se proposalId não for informado', async () => {
      const validBaseData = { amount: 100, status: 'PENDING' }; 
      const validator = new PaymentValidator(validBaseData, mockPaymentRepo, mockProposalRepo);

      const errors = await validator.validateCreate();

      expect(errors).toHaveLength(1);
      expect(errors).toContain('É obrigatório informar o proposalId');
      expect(mockProposalRepo.findById).not.toHaveBeenCalled();
    });

    it('deve retornar erro se o proposalId for informado mas a proposta não existir no banco', async () => {
      const dataWithFakeProposal = { amount: 100, status: 'PENDING', proposalId: 999 };
      const validator = new PaymentValidator(dataWithFakeProposal, mockPaymentRepo, mockProposalRepo);

      mockProposalRepo.findById.mockResolvedValue(null);

      const errors = await validator.validateCreate();

      expect(mockProposalRepo.findById).toHaveBeenCalledWith(999);
      expect(errors).toHaveLength(1);
      expect(errors).toContain('Não existe nenhuma proposta com este proposalId.');
    });

    it('deve passar sem erros se todos os dados forem válidos e a proposta existir', async () => {
      const validData = { amount: 100, status: 'PENDING', proposalId: 1 };
      const validator = new PaymentValidator(validData, mockPaymentRepo, mockProposalRepo);

      mockProposalRepo.findById.mockResolvedValue({ id: 1, title: 'Proposta Teste' });

      const errors = await validator.validateCreate();

      expect(mockProposalRepo.findById).toHaveBeenCalledWith(1);
      expect(errors).toHaveLength(0);
    });
  });
});