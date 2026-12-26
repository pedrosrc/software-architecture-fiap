export default {
  clearMocks: true,
  testEnvironment: 'node',
  roots: ['<rootDir>/tests/unit'],
  setupFiles: ['<rootDir>/tests/unit/setup-env.js'],
  coverageProvider: 'v8',
  coverageDirectory: 'coverage',
  collectCoverageFrom: ['src/**/*.js', 'app.js', 'bootstrap.js', 'routes.js', '!src/**/docs/*.js'],
  coverageThreshold: {
    global: { statements: 80, branches: 80, functions: 80, lines: 80 },
  },
}
