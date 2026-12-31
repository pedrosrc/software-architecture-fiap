export async function secondsUntilAllowed(throttleRepository, subject, { limit, windowMs }) {
  const { attempts, windowStartedAt } = await throttleRepository.registerAttempt(subject, windowMs)
  if (attempts <= limit) return 0
  return Math.max(1, Math.ceil((windowStartedAt.getTime() + windowMs - Date.now()) / 1000))
}
