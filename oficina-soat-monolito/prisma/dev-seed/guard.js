const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', 'postgres']

export function ensureDevelopmentDatabase({ NODE_ENV, DATABASE_URL }) {
  if (NODE_ENV === 'production') {
    throw new Error('A seed de desenvolvimento cria contas com senha pública e não roda em produção.')
  }
  if (!DATABASE_URL || !LOCAL_HOSTS.includes(new URL(DATABASE_URL).hostname)) {
    throw new Error('A seed de desenvolvimento só roda contra um banco local.')
  }
}
