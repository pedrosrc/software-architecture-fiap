import logger from '../../observability/logger.js'
import { escapeHtml } from '../domain/escape-html.js'

const DEFAULT_PORTAL_URL = 'http://localhost:3001'

export function registerPasswordResetEmail(eventBus, mailer) {
  eventBus.on('Auth:PasswordResetRequested', async ({ email, name, token }) => {
    try {
      const portal = (process.env.PORTAL_URL || DEFAULT_PORTAL_URL).replace(/\/$/, '')
      const link = `${portal}/redefinir-senha?token=${token}`
      const body = [
        `<p>Olá, ${escapeHtml(name)}.</p>`,
        `<p><a href="${link}">Definir uma nova senha</a></p>`,
        '<p>O link vale por 30 minutos e só pode ser usado uma vez. Se você não pediu, ignore este e-mail.</p>',
      ].join('')

      await mailer.send(email, 'Defina sua senha', body)
    } catch (error) {
      logger.error({ err: error }, 'Falha ao enviar e-mail de redefinição de senha')
    }
  })
}
