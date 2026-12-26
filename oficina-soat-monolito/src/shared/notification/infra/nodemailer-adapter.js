import nodemailer from 'nodemailer'

export class NodemailerAdapter {
  setupTransporter() {
    const secure = process.env.SMTP_SECURE === 'true'
    const options = {
      host: process.env.SMTP_HOST || 'localhost',
      port: Number(process.env.SMTP_PORT || 1025),
      secure,
    }

    if (process.env.SMTP_USER) {
      options.auth = { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    } else if (process.env.NODE_ENV !== 'production') {
      options.ignoreTLS = true
    }

    return nodemailer.createTransport(options)
  }

  async send(to, subject, body) {
    this.transporter ??= this.setupTransporter()

    await this.transporter.sendMail({
      from: '"Oficina Tech" <noreply@oficinatech.com>',
      to,
      subject,
      html: body,
    })
  }
}
