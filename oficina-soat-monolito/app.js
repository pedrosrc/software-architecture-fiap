import express from 'express'
import pinoHttp from 'pino-http'
import logger from './src/shared/observability/logger.js'
import { setupRoutes } from './routes.js'
import { restrictCorsInProduction } from './src/shared/http/cors.js'

const SENSITIVE_RESPONSE_FIELDS = ['password', 'passwordChangedAt']

export function createApp() {
  const app = express()

  app.set('json replacer', (key, value) => (SENSITIVE_RESPONSE_FIELDS.includes(key) ? undefined : value))
  app.use(pinoHttp({ logger }))
  app.use(restrictCorsInProduction())
  app.use(express.json())
  setupRoutes(app)

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    const status = error.status ?? error.statusCode ?? 500
    if (status >= 500) logger.error({ err: error }, 'Erro não tratado')
    const message = status >= 500 ? 'Internal server error' : 'Requisição inválida'
    return res.status(status).json({ error: error.expose && status === 503 ? error.message : message })
  })

  return app
}
