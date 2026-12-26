import { CPF } from '../../../../../src/contexts/identity/client/domain/value-objects/cpf.vo.js';
import { CNPJ } from '../../../../../src/contexts/identity/client/domain/value-objects/cnpj.vo.js';
import { UserValidator } from '../../../../../src/contexts/identity/auth/application/validators/user.validator.js';
import { ClientValidator } from '../../../../../src/contexts/identity/client/application/validators/client.validator.js';

jest.mock('../../../../../src/contexts/identity/client/domain/value-objects/cpf.vo.js');
jest.mock('../../../../../src/contexts/identity/client/domain/value-objects/cnpj.vo.js');
jest.mock('../../../../../src/contexts/identity/auth/application/validators/user.validator.js');

describe('ClientValidator', () => {
  let mockUserRepository;
  let mockClientRepository;

  beforeEach(() => {
    mockUserRepository = {
      findById: jest.fn(),
    };
    mockClientRepository = {
      findById: jest.fn(),
      findByDocumentAndType: jest.fn(),
    };
    jest.clearAllMocks();
  });

  describe('Construtor e Fallbacks', () => {
    it('deve assumir um objeto vazio caso o argumento data não seja fornecido', () => {
      const validator = new ClientValidator(mockUserRepository, mockClientRepository);
      expect(validator.data).toEqual({});
      expect(validator.errors).toEqual([]);
    });
  });

  describe('validateBase()', () => {
    it('deve retornar erros se os campos obrigatórios estiverem ausentes', async () => {
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateBase();

      expect(errors).toContain('Telefone é obrigatório');
      expect(errors).toContain('Documento é obrigatório');
      expect(errors).toContain('Tipo de documento é obrigatório');
      expect(errors).toContain('Dados do usuário são obrigatórios');
    });

    it('não deve retornar erros se todos os campos base forem fornecidos', async () => {
      const validData = { phone: '11999999999', document: '123', documentType: 'CPF', user: {} };
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, validData);
      const errors = await validator.validateBase();

      expect(errors).toHaveLength(0);
    });
  });

  describe('validateGet()', () => {
    it('deve retornar erro se o ID não for fornecido', async () => {
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateGet(null);
      expect(errors).toContain('ID do Client é obrigatório');
    });

    it('deve retornar erro se o cliente não for encontrado no banco', async () => {
      mockClientRepository.findById.mockResolvedValue(null);
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateGet('123');

      expect(errors).toContain('Client não encontrado');
    });

    it('não deve retornar erro se o cliente for encontrado', async () => {
      mockClientRepository.findById.mockResolvedValue({ id: '123' });
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateGet('123');

      expect(errors).toHaveLength(0);
    });
  });

  describe('validateCreate()', () => {
    it('deve parar a execução e retornar erros caso validateBase falhe', async () => {
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateCreate();
      expect(errors).toContain('Telefone é obrigatório');
      expect(mockClientRepository.findByDocumentAndType).not.toHaveBeenCalled();
    });

    it('deve anexar erros do UserValidator caso os dados do usuário sejam inválidos', async () => {
      const data = { phone: '11', document: '123', documentType: 'CPF', user: { name: 'Teste' } };
      UserValidator.mockImplementation(() => ({
        validateCreate: jest.fn().mockResolvedValue(['Erro no UserValidator'])
      }));

      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      const errors = await validator.validateCreate();

      expect(errors).toContain('Erro no UserValidator');
    });

    it('deve retornar erro se o documento já estiver em uso', async () => {
      const data = { phone: '11', document: '123', documentType: 'CPF', user: {} };
      UserValidator.mockImplementation(() => ({ validateCreate: jest.fn().mockResolvedValue([]) }));
      mockClientRepository.findByDocumentAndType.mockResolvedValue({ id: 'existing-client' });

      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      const errors = await validator.validateCreate();

      expect(errors).toContain('Documento já está em uso');
    });

    it('deve validar um CPF corretamente e não retornar erro', async () => {
      const data = { phone: '11', document: '123', documentType: 'CPF', user: {} };
      UserValidator.mockImplementation(() => ({ validateCreate: jest.fn().mockResolvedValue([]) }));
      mockClientRepository.findByDocumentAndType.mockResolvedValue(null);
      CPF.mockImplementation(() => ({}));

      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      const errors = await validator.validateCreate();

      expect(errors).toHaveLength(0);
      expect(CPF).toHaveBeenCalledWith('123');
    });

    it('deve capturar erro se o CPF for inválido', async () => {
      const data = { phone: '11', document: '123', documentType: 'CPF', user: {} };
      UserValidator.mockImplementation(() => ({ validateCreate: jest.fn().mockResolvedValue([]) }));
      mockClientRepository.findByDocumentAndType.mockResolvedValue(null);
      CPF.mockImplementation(() => { throw new Error('CPF Inválido Mock'); });

      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      const errors = await validator.validateCreate();

      expect(errors).toContain('CPF Inválido Mock');
    });

    it('deve validar um CNPJ corretamente', async () => {
      const data = { phone: '11', document: '123', documentType: 'CNPJ', user: {} };
      UserValidator.mockImplementation(() => ({ validateCreate: jest.fn().mockResolvedValue([]) }));
      mockClientRepository.findByDocumentAndType.mockResolvedValue(null);
      CNPJ.mockImplementation(() => ({}));

      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      const errors = await validator.validateCreate();

      expect(errors).toHaveLength(0);
      expect(CNPJ).toHaveBeenCalledWith('123');
    });

    it('deve retornar erro se o tipo de documento for desconhecido', async () => {
      const data = { phone: '11', document: '123', documentType: 'RG', user: {} };
      UserValidator.mockImplementation(() => ({ validateCreate: jest.fn().mockResolvedValue([]) }));
      mockClientRepository.findByDocumentAndType.mockResolvedValue(null);

      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      const errors = await validator.validateCreate();

      expect(errors).toContain('Tipo de documento inválido');
    });
  });

  describe('validateUptade()', () => {
    it('deve falhar imediatamente se as validações iniciais (usuário ou GET) não passarem', async () => {
      const data = { name: 'Teste', document: '123', documentType: 'CPF' };
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      mockClientRepository.findById.mockResolvedValue(null);
      
      const errors = await validator.validateUptade('123');
      expect(errors.length).toBeGreaterThan(0);
      expect(errors).toContain('Client não encontrado');
    });

    it('deve retornar erro se client.userId existir mas não for encontrado no userRepository', async () => {
      const data = { document: '123', documentType: 'CPF' };
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      mockClientRepository.findById.mockResolvedValue({ id: '1', userId: 'user-id-falso' });
      mockUserRepository.findById.mockResolvedValue(null);
      
      const errors = await validator.validateUptade('1');
      expect(errors).toContain('Usuário não encontrado');
    });

    it('deve retornar erro se documento já estiver em uso por OUTRO cliente', async () => {
      const data = { document: '123', documentType: 'CPF' };
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      
      mockClientRepository.findById.mockResolvedValue({ id: '1', userId: 'user-id-valido' });
      mockUserRepository.findById.mockResolvedValue({ id: 'user-id-valido' });
      mockClientRepository.findByDocumentAndType.mockResolvedValue({ id: '2' }); 

      const errors = await validator.validateUptade('1');
      expect(errors).toContain('Documento já está em uso');
    });

    it('NÃO deve retornar erro de uso de documento se o dono do documento for o próprio cliente atual', async () => {
      const data = { document: '123', documentType: 'CPF' };
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      
      mockClientRepository.findById.mockResolvedValue({ id: '1', userId: 'user-id-valido' });
      mockUserRepository.findById.mockResolvedValue({ id: 'user-id-valido' });
      mockClientRepository.findByDocumentAndType.mockResolvedValue({ id: '1' }); 
      CPF.mockImplementation(() => ({}));

      const errors = await validator.validateUptade('1');
      expect(errors).not.toContain('Documento já está em uso');
    });

    it('deve testar os blocos catch do construtor de documento no update (ex: CNPJ inválido)', async () => {
      const data = { document: '123', documentType: 'CNPJ' };
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      
      mockClientRepository.findById.mockResolvedValue({ id: '1' });
      mockClientRepository.findByDocumentAndType.mockResolvedValue(null);
      CNPJ.mockImplementation(() => { throw new Error('CNPJ Inválido Mock Update'); });

      const errors = await validator.validateUptade('1');
      expect(errors).toContain('CNPJ Inválido Mock Update');
    });

    it('deve retornar erro de documento inválido caso não seja CPF ou CNPJ', async () => {
      const data = { document: '123', documentType: 'PASSAPORTE' };
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, data);
      
      mockClientRepository.findById.mockResolvedValue({ id: '1' });
      mockClientRepository.findByDocumentAndType.mockResolvedValue(null);

      const errors = await validator.validateUptade('1');
      expect(errors).toContain('Tipo de documento inválido');
    });
  });

  describe('validateUserFields()', () => {
    it('deve adicionar erro caso name, email ou password sejam passados diretamente', async () => {
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, { name: 'Indevido' });
      await validator.validateUserFields();
      expect(validator.errors).toContain('Dados de usuário informados, por favor, utilize a rota adequada.');
      const validator2 = new ClientValidator(mockUserRepository, mockClientRepository, { password: '123' });
      await validator2.validateUserFields();
      expect(validator2.errors).toContain('Dados de usuário informados, por favor, utilize a rota adequada.');
    });

    it('não deve adicionar erros se os campos proibidos não existirem', async () => {
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, { document: '123' });
      await validator.validateUserFields();
      expect(validator.errors).toHaveLength(0);
    });
  });

  describe('validateRestore()', () => {
    it('deve retornar erro se cliente não for encontrado', async () => {
      mockClientRepository.findById.mockResolvedValue(null);
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateRestore('123');
      expect(errors).toContain('Cliente não encontrado');
    });

    it('deve retornar erro se cliente não estiver deletado (deletedAt nulo)', async () => {
      mockClientRepository.findById.mockResolvedValue({ id: '123', deletedAt: null });
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateRestore('123');
      expect(errors).toContain('Cliente não está deletado');
    });

    it('deve passar a validação se o cliente existir e estiver deletado', async () => {
      mockClientRepository.findById.mockResolvedValue({ id: '123', deletedAt: new Date() });
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateRestore('123');
      expect(errors).toHaveLength(0);
    });
  });

  describe('validateDelete()', () => {
    it('deve retornar erro se cliente não for encontrado', async () => {
      mockClientRepository.findById.mockResolvedValue(null);
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateDelete('123');
      expect(errors).toContain('Cliente não encontrado');
    });

    it('deve retornar erro se o cliente já possuir deletedAt (já deletado)', async () => {
      mockClientRepository.findById.mockResolvedValue({ id: '123', deletedAt: new Date(), user: { status: 'ACTIVE' } });
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateDelete('123');
      expect(errors).toContain('Cliente já está inativo');
    });

    it('deve retornar erro se o usuário atrelado já estiver inativo', async () => {
      mockClientRepository.findById.mockResolvedValue({ id: '123', deletedAt: null, user: { status: 'INACTIVE' } });
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateDelete('123');
      expect(errors).toContain('Cliente já está inativo');
    });

    it('não deve retornar erros se o cliente estiver apto para deleção', async () => {
      mockClientRepository.findById.mockResolvedValue({ id: '123', deletedAt: null, user: { status: 'ACTIVE' } });
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateDelete('123');
      expect(errors).toHaveLength(0);
    });
  });

  describe('validateFindByDocument()', () => {
    it('deve retornar erro se o documento não for fornecido', async () => {
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateFindByDocument(null);
      expect(errors).toContain('Documento é obrigatório');
    });

    it('não deve retornar erros se o documento for fornecido', async () => {
      const validator = new ClientValidator(mockUserRepository, mockClientRepository, {});
      const errors = await validator.validateFindByDocument('123456');
      expect(errors).toHaveLength(0);
    });
  });
});