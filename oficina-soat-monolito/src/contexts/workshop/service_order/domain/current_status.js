export function currentStatus(status) {
  if (!Array.isArray(status)) return status
  return [...status]
    .sort((first, second) => new Date(first.createdAt) - new Date(second.createdAt))
    .at(-1)?.status
}
