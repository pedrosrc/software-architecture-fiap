import request from 'supertest'
import express from 'express'
import { restrictCorsInProduction } from '../../../src/shared/http/cors.js'

const ALLOWED_ORIGIN = 'https://soat.pedroleo.dev'
const OTHER_ORIGIN = 'https://atacante.example.com'

describe('CORS', () => {
  const originalEnvironment = process.env.NODE_ENV

  afterEach(() => {
    process.env.NODE_ENV = originalEnvironment
  })

  function preflight(origin) {
    return request(express().use(restrictCorsInProduction()))
      .options('/auth/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
  }

  it('libera o domínio do portal em produção', async () => {
    process.env.NODE_ENV = 'production'

    const response = await preflight(ALLOWED_ORIGIN)

    expect(response.status).toBe(204)
    expect(response.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN)
  })

  it('não autoriza outra origem em produção', async () => {
    process.env.NODE_ENV = 'production'

    const response = await preflight(OTHER_ORIGIN)

    expect(response.headers['access-control-allow-origin']).not.toBe(OTHER_ORIGIN)
  })

  it('não envia cabeçalhos de CORS fora de produção', async () => {
    process.env.NODE_ENV = 'development'

    const response = await preflight(ALLOWED_ORIGIN)

    expect(response.headers['access-control-allow-origin']).toBeUndefined()
  })
})
