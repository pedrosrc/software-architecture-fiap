const MAX_INTEGER = 2147483647

const SCALARS = {
  string: { matches: (value) => typeof value === 'string' && !value.includes('\u0000'), expected: 'texto' },
  number: { matches: (value) => Number.isFinite(value), expected: 'um número' },
  positiveInteger: {
    matches: (value) => Number.isInteger(value) && value > 0 && value <= MAX_INTEGER,
    expected: 'um número inteiro positivo',
  },
  boolean: { matches: (value) => typeof value === 'boolean', expected: 'um booleano' },
}

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

export const nullable = (rule) => ({ nullable: rule })
export const either = (...rules) => ({ either: rules })

function problemsOf(value, rule, path) {
  if (typeof rule === 'string') {
    const scalar = SCALARS[rule]
    return scalar.matches(value) ? [] : [`${path} deve ser ${scalar.expected}`]
  }
  if (rule.nullable) return value === null ? [] : problemsOf(value, rule.nullable, path)
  if (rule.either) {
    const attempts = rule.either.map((option) => problemsOf(value, option, path))
    if (attempts.some((problems) => problems.length === 0)) return []
    return attempts.at(-1)
  }
  if (Array.isArray(rule)) {
    if (!Array.isArray(value)) return [`${path} deve ser uma lista`]
    return value.flatMap((item, index) => problemsOf(item, rule[0], `${path}[${index}]`))
  }
  if (!isPlainObject(value)) return [`${path} deve ser um objeto`]
  return Object.entries(rule)
    .filter(([key]) => value[key] !== undefined)
    .flatMap(([key, fieldRule]) => problemsOf(value[key], fieldRule, path ? `${path}.${key}` : key))
}

export function validateBody(shape) {
  return (req, res, next) => {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: ['Corpo da requisição deve ser um objeto JSON'] })
    }
    const problems = problemsOf(req.body, shape, '')
    if (problems.length > 0) return res.status(400).json({ error: problems })
    return next()
  }
}
