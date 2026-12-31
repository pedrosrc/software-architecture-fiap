const MINIMUM_LENGTH = 6
const MAXIMUM_LENGTH = 50

export function passwordProblem(password) {
  if (typeof password !== 'string') return 'Senha deve ser um texto'
  if (password.length < MINIMUM_LENGTH || password.length > MAXIMUM_LENGTH) {
    return `Senha deve ter entre ${MINIMUM_LENGTH} e ${MAXIMUM_LENGTH} caracteres`
  }
  return null
}
