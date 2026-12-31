import bcrypt from 'bcryptjs'
import { PasswordService } from '../../../../../src/contexts/identity/auth/application/password.service.js'
import eventBus from '../../../../../src/shared/events/event-bus.js'

jest.mock('../../../../../src/shared/database/transaction.js', () => ({ runInTransaction: (work) => work() }))

const account = { id: 'u1', email: 'ana@example.com', name: 'Ana', status: 'ACTIVE', password: bcrypt.hashSync('atual-123', 4) }
const repositories = {
  userRepository: { findByEmail: jest.fn(), update: jest.fn() },
  clientRepository: { findByDocument: jest.fn(), findByUserId: jest.fn() },
  refreshTokenRepository: { regenerateRefreshToken: jest.fn() },
  resetTokenRepository: { issue: jest.fn(), consume: jest.fn() },
  throttleRepository: { registerAttempt: jest.fn(), clear: jest.fn() },
}
const { userRepository, clientRepository, refreshTokenRepository, resetTokenRepository, throttleRepository } = repositories
const service = new PasswordService(repositories)
const settle = () => new Promise((resolve) => setImmediate(resolve))
const events = jest.fn()
eventBus.on('Auth:PasswordResetRequested', events)

beforeEach(() => {
  throttleRepository.registerAttempt.mockResolvedValue({ attempts: 1, windowStartedAt: new Date() })
  userRepository.findByEmail.mockResolvedValue(account)
  userRepository.update.mockResolvedValue(account)
  resetTokenRepository.issue.mockResolvedValue('token-de-uso-unico')
  resetTokenRepository.consume.mockResolvedValue(account)
})

describe('pedido de redefinição', () => {
  it('emite o link para uma conta ativa', async () => {
    const result = await service.requestReset({ identifier: account.email })
    await settle()

    expect(result.status).toBe(202)
    expect(events).toHaveBeenCalledWith({ email: account.email, name: 'Ana', token: 'token-de-uso-unico' })
  })

  it.each([
    ['conta inexistente', null],
    ['conta inativa', { ...account, status: 'INACTIVE' }],
  ])('responde igual e não envia nada para %s', async (_, found) => {
    userRepository.findByEmail.mockResolvedValue(found)

    const result = await service.requestReset({ identifier: account.email })
    await settle()

    expect(result.status).toBe(202)
    expect(resetTokenRepository.issue).not.toHaveBeenCalled()
  })

  it('não altera a resposta quando a emissão falha', async () => {
    resetTokenRepository.issue.mockRejectedValue(new Error('banco fora'))

    await expect(service.requestReset({ identifier: account.email })).resolves.toMatchObject({ status: 202 })
    await settle()
  })

  it('recusa identificador inválido e excesso de pedidos', async () => {
    await expect(service.requestReset({ identifier: 'abc' })).resolves.toMatchObject({ status: 400 })
    throttleRepository.registerAttempt.mockResolvedValue({ attempts: 4, windowStartedAt: new Date() })
    await expect(service.requestReset({ identifier: account.email })).resolves.toMatchObject({ status: 429 })
  })
})

describe('redefinição', () => {
  it('troca a senha e libera o login por e-mail e CPF', async () => {
    clientRepository.findByUserId.mockResolvedValue({ documentType: 'CPF', document: '52998224725' })

    const result = await service.reset({ token: 't', password: 'nova-senha' })

    expect(result).toEqual({ status: 204 })
    expect(userRepository.update).toHaveBeenCalledWith('u1', { password: 'nova-senha' })
    expect(throttleRepository.clear.mock.calls.map(([subject]) => subject)).toEqual([
      'email:ana@example.com',
      'cpf:52998224725',
    ])
  })

  it.each([
    ['sem token', { password: 'nova-senha' }],
    ['senha curta', { token: 't', password: '123' }],
  ])('recusa %s sem consumir o link', async (_, data) => {
    await expect(service.reset(data)).resolves.toMatchObject({ status: 400 })
    expect(resetTokenRepository.consume).not.toHaveBeenCalled()
  })

  it('recusa link inválido', async () => {
    resetTokenRepository.consume.mockResolvedValue(null)

    await expect(service.reset({ token: 't', password: 'nova-senha' })).resolves.toMatchObject({ status: 400 })
    expect(userRepository.update).not.toHaveBeenCalled()
  })

  it('responde 500 em caso de erro interno', async () => {
    resetTokenRepository.consume.mockRejectedValue(new Error('banco fora'))

    await expect(service.reset({ token: 't', password: 'nova-senha' })).resolves.toMatchObject({ status: 500 })
  })
})

describe('troca de senha', () => {
  it('exige a senha atual correta', async () => {
    const result = await service.change(account, { currentPassword: 'errada', newPassword: 'nova-senha' })

    expect(result).toEqual({ status: 400, error: 'Senha atual incorreta' })
    expect(userRepository.update).not.toHaveBeenCalled()
  })

  it('devolve novos tokens', async () => {
    refreshTokenRepository.regenerateRefreshToken.mockResolvedValue({ token: 'a', refreshToken: 'r' })

    const result = await service.change(account, { currentPassword: 'atual-123', newPassword: 'nova-senha' })

    expect(result).toEqual({ status: 200, data: { access_token: 'a', refresh_token: 'r' } })
  })

  it('valida os campos e limita as tentativas', async () => {
    await expect(service.change(account, { newPassword: 'nova-senha' })).resolves.toMatchObject({ status: 400 })
    await expect(service.change(account, { currentPassword: 'x', newPassword: '1' })).resolves.toMatchObject({ status: 400 })
    throttleRepository.registerAttempt.mockResolvedValue({ attempts: 6, windowStartedAt: new Date() })
    await expect(
      service.change(account, { currentPassword: 'atual-123', newPassword: 'nova-senha' })
    ).resolves.toMatchObject({ status: 429 })
  })
})
