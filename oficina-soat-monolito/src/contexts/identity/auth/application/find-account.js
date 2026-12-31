export async function findAccount(identifier, { userRepository, clientRepository }) {
  if (!identifier.isCpf) {
    return { user: await userRepository.findByEmail(identifier.value), clientRemoved: false }
  }

  const client = await clientRepository.findByDocument(identifier.value)
  if (client?.documentType !== 'CPF') return { user: null, clientRemoved: false }
  return { user: client.user, clientRemoved: Boolean(client.deletedAt) }
}
