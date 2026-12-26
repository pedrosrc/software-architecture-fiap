export function pick(source, keys) {
  return Object.fromEntries(
    keys.filter((key) => source?.[key] !== undefined).map((key) => [key, source[key]])
  )
}
