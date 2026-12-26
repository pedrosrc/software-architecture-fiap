const { randomUUID } = require('node:crypto')

process.env.NODE_ENV = 'test'
process.env.JWT_SECRET = randomUUID()
