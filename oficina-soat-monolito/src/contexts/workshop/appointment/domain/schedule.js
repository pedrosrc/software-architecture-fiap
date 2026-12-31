export const TIME_ZONE = 'America/Sao_Paulo'

const DAY_MS = 24 * 60 * 60 * 1000
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const INSTANT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/

const localFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

function localParts(instant) {
  const parts = Object.fromEntries(localFormat.formatToParts(instant).map(({ type, value }) => [type, Number(value)]))
  const wallClock = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
  return { ...parts, wallClock, weekday: new Date(wallClock).getUTCDay() }
}

function instantAt(wallClock) {
  const offset = localParts(new Date(wallClock)).wallClock - wallClock
  return new Date(wallClock - offset)
}

function readPositive(name, fallback) {
  const value = Number(process.env[name])
  return Number.isInteger(value) && value > 0 ? value : fallback
}

export function scheduleSettings() {
  return {
    openHour: readPositive('SCHEDULE_OPEN_HOUR', 8),
    closeHour: readPositive('SCHEDULE_CLOSE_HOUR', 18),
    slotsPerHour: readPositive('SCHEDULE_SLOTS_PER_HOUR', 2),
    horizonDays: readPositive('SCHEDULE_HORIZON_DAYS', 60),
  }
}

export function parseInstant(value) {
  if (typeof value !== 'string' || !INSTANT_PATTERN.test(value)) return null
  const instant = new Date(value)
  return Number.isNaN(instant.getTime()) ? null : instant
}

export function parseDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return null
  const midnight = Date.parse(`${value}T00:00:00Z`)
  if (Number.isNaN(midnight) || new Date(midnight).toISOString().slice(0, 10) !== value) return null
  return midnight
}

export function dayRange(midnight) {
  return { gte: instantAt(midnight), lt: instantAt(midnight + DAY_MS) }
}

export function isBookable(instant, now = new Date(), settings = scheduleSettings()) {
  const { weekday, hour, minute, second } = localParts(instant)
  const onTheHour = minute === 0 && second === 0 && instant.getUTCMilliseconds() === 0
  const businessDay = weekday >= 1 && weekday <= 5
  const businessHour = hour >= settings.openHour && hour < settings.closeHour
  const withinHorizon = instant > now && instant - now <= settings.horizonDays * DAY_MS
  return onTheHour && businessDay && businessHour && withinHorizon
}

export function slotsOfDay(midnight, now = new Date(), settings = scheduleSettings()) {
  const hours = Array.from({ length: Math.max(0, settings.closeHour - settings.openHour) }, (_, index) => settings.openHour + index)
  return hours
    .map((hour) => instantAt(midnight + hour * 60 * 60 * 1000))
    .filter((instant) => isBookable(instant, now, settings))
}
