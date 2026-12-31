import { ensureDevelopmentDatabase } from '../../../prisma/dev-seed/guard.js'

const local = 'postgresql://user:secret@localhost:5432/oficina'

describe('proteção da seed de desenvolvimento', () => {
  it.each([local, 'postgresql://u@127.0.0.1/db', 'postgresql://u@[::1]/db', 'postgresql://u@postgres:5432/db'])(
    'aceita o banco local %s',
    (DATABASE_URL) => {
      expect(() => ensureDevelopmentDatabase({ DATABASE_URL })).not.toThrow()
    }
  )

  it('recusa produção mesmo com banco local', () => {
    expect(() => ensureDevelopmentDatabase({ NODE_ENV: 'production', DATABASE_URL: local })).toThrow('produção')
  })

  it.each([undefined, 'postgresql://u@db.exemplo.com:5432/oficina'])('recusa o banco %s', (DATABASE_URL) => {
    expect(() => ensureDevelopmentDatabase({ DATABASE_URL })).toThrow('local')
  })
})
