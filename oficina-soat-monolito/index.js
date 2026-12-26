import './src/shared/observability/apm.js'
import { createApp } from './app.js'
import { registerListeners } from './bootstrap.js'
import prisma from './src/shared/database/prisma.js'
import logger from './src/shared/observability/logger.js'

const SHUTDOWN_TIMEOUT_MS = 10000

const missingVariables = ['DATABASE_URL', 'JWT_SECRET'].filter((name) => !process.env[name])
if (missingVariables.length > 0) {
  logger.fatal(`Variáveis de ambiente obrigatórias ausentes: ${missingVariables.join(', ')}`)
  process.exit(1)
}

registerListeners()

const port = Number(process.env.PORT || 3000)
const server = createApp().listen(port, () => {
  logger.info(`Aplicação ouvindo na porta ${port}; documentação em /api-docs`)
})

function shutdown(signal) {
  logger.info(`${signal} recebido; encerrando`)
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref()
  server.close(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
  server.closeIdleConnections()
}

process.once('SIGTERM', () => shutdown('SIGTERM'))
process.once('SIGINT', () => shutdown('SIGINT'))
