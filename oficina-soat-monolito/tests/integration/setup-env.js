const { randomUUID } = require('node:crypto')

const databaseUrl = process.env.DATABASE_URL
const databaseName = databaseUrl ? new URL(databaseUrl).pathname.slice(1) : ''

if (!databaseName.includes('test')) {
  throw new Error(
    'Os testes de integração apagam os dados: defina DATABASE_URL apontando para um banco descartável com "test" no nome.'
  )
}

process.env.NODE_ENV = 'test'
process.env.JWT_SECRET ||= randomUUID()
process.env.MP_ACCESS_TOKEN = 'token-ficticio-de-teste'
process.env.NEW_RELIC_ENABLED = 'false'
