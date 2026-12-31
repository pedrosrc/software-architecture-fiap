import { ClientProfileValidator } from '../../../../../src/contexts/identity/client/application/validators/client-profile.validator.js'

const repository = { findByDocumentAndType: jest.fn() }
const validate = (data) => new ClientProfileValidator(repository).validate(data)
const valid = { document: '529.982.247-25', phone: '(11) 98765-4321' }

describe('ClientProfileValidator', () => {
  it('aceita CPF e telefone, com endereço opcional', async () => {
    await expect(validate(valid)).resolves.toEqual([])
  })

  it.each([
    [{ ...valid, document: '111.111.111-11' }, 'CPF inválido'],
    [{ ...valid, document: 'abc52998224725' }, 'CPF inválido'],
    [{ ...valid, phone: '123' }, 'Telefone deve ter DDD e número'],
    [{ phone: valid.phone }, 'CPF é obrigatório'],
    [{ document: valid.document }, 'Telefone é obrigatório'],
  ])('recusa %o', async (data, message) => {
    await expect(validate(data)).resolves.toContain(message)
  })

  it('exige endereço completo quando informado', async () => {
    await expect(validate({ ...valid, address: { street: 'Rua A' } })).resolves.toHaveLength(1)
  })

  it('recusa CPF já cadastrado', async () => {
    repository.findByDocumentAndType.mockResolvedValue({ id: 'c1' })

    await expect(validate(valid)).resolves.toEqual([expect.stringContaining('já tem cadastro')])
  })
})
