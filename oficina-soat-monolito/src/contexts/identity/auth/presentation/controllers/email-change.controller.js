import { createEmailChangeService } from '../../email-change.module.js'
import { INVALID_EMAIL_LINK_MESSAGE } from '../../application/email-change.service.js'

const emailChangeService = createEmailChangeService()

export class EmailChangeController {
  static async confirm(req, res) {
    if (await emailChangeService.confirm(req.body.token)) return res.sendStatus(204)
    return res.status(400).json({ error: INVALID_EMAIL_LINK_MESSAGE })
  }
}
