import { Plate } from '../../../../../src/contexts/workshop/vehicle/domain/value-objects/plate.vo.js';

describe('Plate (Value Object)', () => {
  describe('static clean()', () => {
    it('deve retornar string vazia quando valor é null/undefined', () => {
      expect(Plate.clean(null)).toBe('');
      expect(Plate.clean(undefined)).toBe('');
      expect(Plate.clean('')).toBe('');
    });

    it('deve remover caracteres especiais e retornar em maiúsculas', () => {
      expect(Plate.clean('abc-1234')).toBe('ABC1234');
      expect(Plate.clean('abc 1234')).toBe('ABC1234');
      expect(Plate.clean('abc.1234')).toBe('ABC1234');
    });

    it('deve converter letras minúsculas para maiúsculas', () => {
      expect(Plate.clean('abc1234')).toBe('ABC1234');
    });
  });

  describe('static isValid()', () => {
    it('deve retornar false para valores falsy', () => {
      expect(Plate.isValid('')).toBe(false);
      expect(Plate.isValid(null)).toBe(false);
      expect(Plate.isValid(undefined)).toBe(false);
    });

    it('deve validar placa no formato antigo (ABC1234)', () => {
      expect(Plate.isValid('ABC1234')).toBe(true);
    });

    it('deve validar placa no formato Mercosul (ABC1D23)', () => {
      expect(Plate.isValid('ABC1D23')).toBe(true);
    });

    it('deve rejeitar placas com formato inválido', () => {
      expect(Plate.isValid('ABCD1234')).toBe(false);
      expect(Plate.isValid('AB1234')).toBe(false);
      expect(Plate.isValid('ABC12345')).toBe(false);
      expect(Plate.isValid('1234ABC')).toBe(false);
    });
  });

  describe('constructor', () => {
    it('deve criar instância com placa antiga válida', () => {
      const plate = new Plate('ABC-1234');
      expect(plate.value).toBe('ABC1234');
    });

    it('deve criar instância com placa Mercosul válida', () => {
      const plate = new Plate('abc1d23');
      expect(plate.value).toBe('ABC1D23');
    });

    it('deve lançar erro para placa inválida', () => {
      expect(() => new Plate('INVALIDA')).toThrow('Placa de veículo inválida: "INVALIDA"');
    });

    it('deve lançar erro para placa vazia', () => {
      expect(() => new Plate('')).toThrow('Placa de veículo inválida: ""');
    });

    it('deve lançar erro para placa null', () => {
      expect(() => new Plate(null)).toThrow('Placa de veículo inválida: "null"');
    });
  });

  describe('getter e setter value', () => {
    it('deve retornar o valor correto pelo getter', () => {
      const plate = new Plate('XYZ9876');
      expect(plate.value).toBe('XYZ9876');
    });
  });
});
