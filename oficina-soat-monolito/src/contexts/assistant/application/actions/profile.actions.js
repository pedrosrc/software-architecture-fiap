import { Email } from '../../../identity/auth/domain/value-objects/email.vo.js'
import { Name } from '../../../identity/auth/domain/value-objects/name.vo.js'
import { isCompleteAddress } from '../../../identity/client/domain/is-complete-address.js'
import { ActionError } from './action-error.js'

const ADDRESS_LABELS = {
  street: 'logradouro',
  number: 'número',
  complement: 'complemento',
  neighborhood: 'bairro',
  city: 'cidade',
  state: 'estado',
  zipCode: 'CEP',
  country: 'país',
}

export const PROFILE_MESSAGES = {
  NOT_FOUND: 'Cadastro de cliente não encontrado',
  NOTHING_TO_CHANGE: 'Informe o que deve ser alterado no cadastro',
  INVALID_NAME: 'Nome inválido',
  INVALID_PHONE: 'Informe o telefone com DDD',
  INCOMPLETE_ADDRESS: 'Informe o endereço completo',
  INVALID_EMAIL: 'E-mail inválido',
  SAME_EMAIL: 'Este já é o e-mail da conta',
}

async function requireClient(clientRepository, scope) {
  const client = await clientRepository.findByUserId(scope.userId)
  if (!client || client.deletedAt) throw new ActionError(PROFILE_MESSAGES.NOT_FOUND, 404)
  return client
}

function accepts(ValueObject, value) {
  try {
    new ValueObject(value)
    return true
  } catch {
    return false
  }
}

const differences = (wanted, current) =>
  Object.fromEntries(
    Object.entries(wanted).filter(([field, value]) => value && value !== (current?.[field] ?? ''))
  )

function readChanges({ name, phone, address }, client) {
  const changes = differences({ name: name?.trim(), phone: phone?.replace(/\D/g, '') }, { ...client, name: client.user.name })
  const trimmed = Object.fromEntries(
    Object.keys(ADDRESS_LABELS).map((field) => [field, address?.[field]?.trim()])
  )
  const addressChanges = differences(trimmed, client.address)

  if (changes.name && !accepts(Name, changes.name)) throw new ActionError(PROFILE_MESSAGES.INVALID_NAME)
  if (changes.phone && !/^\d{10,11}$/.test(changes.phone)) throw new ActionError(PROFILE_MESSAGES.INVALID_PHONE)
  if (Object.keys(addressChanges).length === 0) return changes
  if (!client.address && !isCompleteAddress(addressChanges)) {
    throw new ActionError(PROFILE_MESSAGES.INCOMPLETE_ADDRESS)
  }
  return { ...changes, address: addressChanges }
}

function describeChanges({ address = {}, ...fields }) {
  const labels = { name: 'nome', phone: 'telefone' }
  return [
    ...Object.entries(fields).map(([field, value]) => `${labels[field]} para ${value}`),
    ...Object.entries(address).map(([field, value]) => `${ADDRESS_LABELS[field]} para ${value}`),
  ].join('; ')
}

const updateProfileAction = ({ clientRepository, clientService, userRepository }) => ({
  async describe(input, scope) {
    const changes = readChanges(input, await requireClient(clientRepository, scope))
    if (Object.keys(changes).length === 0) throw new ActionError(PROFILE_MESSAGES.NOTHING_TO_CHANGE)
    return { params: { changes }, summary: `Alterar no seu cadastro: ${describeChanges(changes)}` }
  },

  async execute({ changes: { name, ...profile } }, scope) {
    const client = await requireClient(clientRepository, scope)
    if (Object.keys(profile).length > 0) {
      const { errors } = await clientService.update(client.id, profile, scope)
      if (errors) throw new ActionError(errors)
    }
    if (name) await userRepository.update(scope.userId, { name })
  },
})

const changeEmailAction = ({ clientRepository, userRepository, emailChangeService }) => ({
  requiresPassword: true,

  subjectOf: () => 'email',

  async describe({ email }, scope) {
    const newEmail = email?.trim().toLowerCase()
    if (!newEmail || !accepts(Email, newEmail)) throw new ActionError(PROFILE_MESSAGES.INVALID_EMAIL)
    const client = await requireClient(clientRepository, scope)
    if (client.user.email.toLowerCase() === newEmail) throw new ActionError(PROFILE_MESSAGES.SAME_EMAIL)

    return {
      params: { email: newEmail },
      summary: `Enviar para ${newEmail} o link que troca o e-mail da sua conta`,
    }
  },

  async execute({ email }, scope) {
    await emailChangeService.request(await userRepository.findById(scope.userId), email)
  },
})

export const profileActions = (dependencies) => ({
  UPDATE_PROFILE: updateProfileAction(dependencies),
  CHANGE_EMAIL: changeEmailAction(dependencies),
})
