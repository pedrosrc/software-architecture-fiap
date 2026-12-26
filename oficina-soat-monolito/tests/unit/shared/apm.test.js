const loadApm = () => {
  let apm;
  jest.isolateModules(() => {
    apm = require('../../../src/shared/observability/apm.js');
  });
  return apm;
};

describe('observabilidade', () => {
  const originalEnv = process.env;

  afterAll(() => {
    process.env = originalEnv;
  });

  it.each([
    ['desabilitado', { NEW_RELIC_ENABLED: 'false', NEW_RELIC_LICENSE_KEY: 'x' }],
    ['sem licença', { NEW_RELIC_ENABLED: 'true', NEW_RELIC_LICENSE_KEY: '' }],
  ])('não faz nada quando o agente está %s', (_, env) => {
    process.env = { ...originalEnv, ...env };

    const apm = loadApm();

    expect(() => apm.recordCustomEvent('evento', {})).not.toThrow();
    expect(() => apm.noticeError(new Error('x'), {})).not.toThrow();
  });
});
