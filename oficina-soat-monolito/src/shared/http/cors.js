import cors from 'cors'

const PRODUCTION_ORIGIN = 'https://soat.pedroleo.dev'

export function restrictCorsInProduction() {
  const origin = process.env.NODE_ENV === 'production' ? PRODUCTION_ORIGIN : false
  return cors({ origin })
}
