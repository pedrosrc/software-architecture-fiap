export const TOKEN_LIFETIME = '2m'
export const ACTION_LIFETIME_MS = 10 * 60 * 1000
export const MAX_MESSAGE_LENGTH = 1000
export const MESSAGE_LIMIT = { limit: 15, windowMs: 60 * 1000 }

export const MESSAGES = {
  EMPTY_MESSAGE: 'Escreva uma mensagem',
  MESSAGE_TOO_LONG: `A mensagem deve ter no máximo ${MAX_MESSAGE_LENGTH} caracteres`,
  INVALID_CONVERSATION: 'Conversa inválida',
  TOO_MANY_MESSAGES: 'Muitas mensagens em pouco tempo. Aguarde um instante e tente de novo',
  UNAVAILABLE: 'O assistente está indisponível no momento. Tente novamente em instantes',
  ORDER_NOT_FOUND: 'Ordem de serviço não encontrada',
  ACTION_NOT_FOUND: 'Ação não encontrada',
  ACTION_CLOSED: 'Essa ação não pode mais ser alterada',
  ACTION_EXPIRED: 'O prazo para confirmar essa ação acabou. Peça novamente ao assistente',
}
