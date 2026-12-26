export default {
  clearMocks: true,
  testEnvironment: 'node',
  roots: ['<rootDir>/tests/integration'],
  setupFiles: ['<rootDir>/tests/integration/setup-env.js'],
  testTimeout: 30000,
}
