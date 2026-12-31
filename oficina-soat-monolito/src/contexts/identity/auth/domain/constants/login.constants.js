export const MAX_LOGIN_ATTEMPTS = 5
export const LOGIN_WINDOW_MS = 15 * 60 * 1000
export const TOO_MANY_ATTEMPTS_MESSAGE = 'Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente.'
export const INVALID_IDENTIFIER_MESSAGE = 'Informe um CPF ou e-mail válido'
export const INVALID_CREDENTIALS_MESSAGES = {
  cpf: 'CPF ou senha inválidos',
  email: 'E-mail ou senha inválidos',
}
export const INACTIVE_USER_MESSAGE = 'Usuário inativo'
export const MAX_RESET_REQUESTS = 3
export const RESET_LINK_LIFETIME_MS = 30 * 60 * 1000
export const RESET_REQUESTED_MESSAGE =
  'Se houver uma conta com esses dados, enviaremos um link para o e-mail cadastrado.'
export const INVALID_RESET_LINK_MESSAGE = 'Link inválido ou expirado. Peça um novo.'
export const WRONG_CURRENT_PASSWORD_MESSAGE = 'Senha atual incorreta'
