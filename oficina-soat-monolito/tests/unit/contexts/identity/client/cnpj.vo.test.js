import { CNPJ } from "../../../../../src/contexts/identity/client/domain/value-objects/cnpj.vo";

describe('CNPJ Value Object', () => {
  
  describe('Construtor e Getters/Setters', () => {
    it('deve instanciar e limpar o valor caso o CNPJ seja válido', () => {
      const cnpj = new CNPJ('00.000.000/0001-91');
      expect(cnpj.value).toBe('00000000000191');
    });

    it('deve lançar um erro caso tente instanciar com um CNPJ inválido', () => {
      expect(() => new CNPJ('123')).toThrow('CNPJ inválido');
    });

    it('deve ser possível usar o setter para alterar o valor da instância', () => {
      const cnpj = new CNPJ('00.000.000/0001-91');
      cnpj.value = 'novoValor';
      expect(cnpj.value).toBe('novoValor');
    });
  });

  describe('clean()', () => {
    it('deve remover todos os caracteres não numéricos de uma string', () => {
      expect(CNPJ.clean('11.222.333/4444-55')).toBe('11222333444455');
      expect(CNPJ.clean('a1b2c3!@#')).toBe('123');
    });
  });

  describe('isValid()', () => {
    it('deve retornar falso se for vazio ou possuir apenas letras', () => {
      expect(CNPJ.isValid('')).toBe(false);
      expect(CNPJ.isValid('ApenasLetrasAqui')).toBe(false);
    });

    it('deve retornar falso se o tamanho limpo for diferente de 14 dígitos', () => {
      expect(CNPJ.isValid('1234567890123')).toBe(false);
      expect(CNPJ.isValid('123456789012345')).toBe(false);
    });

    it('deve retornar falso para sequências repetidas conhecidas', () => {
      expect(CNPJ.isValid('00000000000000')).toBe(false);
      expect(CNPJ.isValid('11111111111111')).toBe(false);
      expect(CNPJ.isValid('99999999999999')).toBe(false);
    });

    it('deve retornar falso se o primeiro dígito verificador estiver errado', () => {
      expect(CNPJ.isValid('00000000000181')).toBe(false);
    });

    it('deve retornar falso se o segundo dígito verificador estiver errado', () => {
      expect(CNPJ.isValid('00000000000192')).toBe(false);
    });

    it('deve retornar verdadeiro para um CNPJ válido com e sem máscara', () => {
      expect(CNPJ.isValid('00.000.000/0001-91')).toBe(true);
      expect(CNPJ.isValid('00000000000191')).toBe(true);
      
      expect(CNPJ.isValid('11.444.777/0001-61')).toBe(true);
    });
  });
});