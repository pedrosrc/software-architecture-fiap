import logger from '../../observability/logger.js'
import { escapeHtml } from '../domain/escape-html.js'

const DEFAULT_PORTAL_URL = 'http://localhost:3001'

export function registerEmailChangeEmails(eventBus, mailer) {
  eventBus.on('Auth:EmailChangeRequested', async ({ name, currentEmail, newEmail, token }) => {
    const portal = (process.env.PORTAL_URL || DEFAULT_PORTAL_URL).replace(/\/$/, '')
    const greeting = `<p>Olá, ${escapeHtml(name)}.</p>`
    try {
      await mailer.send(
        newEmail,
        'Confirme seu novo e-mail',
        [
          greeting,
          `<p><a href="${portal}/confirmar-email?token=${token}">Usar este e-mail na minha conta</a></p>`,
          '<p>O link vale por 30 minutos e só pode ser usado uma vez. Se você não pediu, ignore este e-mail.</p>',
        ].join('')
      )
      await mailer.send(
        currentEmail,
        'Pedido de troca de e-mail',
        `${greeting}<p>Pediram a troca do e-mail da sua conta. Nada muda até a confirmação no novo endereço. Se não foi você, altere sua senha.</p>`
      )
    } catch (error) {
      logger.error({ err: error }, 'Falha ao enviar os e-mails de troca de endereço')
    }
  })
}
