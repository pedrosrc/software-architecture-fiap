import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(path.join(process.cwd(), 'package.json'))

function findPreloadedAgent() {
  const entry = Object.keys(require.cache).find((file) => file.endsWith('/node_modules/newrelic/index.js'))
  return entry ? require.cache[entry].exports : null
}

function loadAgent() {
  const preloaded = findPreloadedAgent()
  if (preloaded) return preloaded
  if (process.env.NEW_RELIC_ENABLED !== 'true' || !process.env.NEW_RELIC_LICENSE_KEY) return null
  process.env.NEW_RELIC_NO_CONFIG_FILE = 'true'
  return require('newrelic')
}

const agent = loadAgent()

export function recordCustomEvent(eventName, attributes) {
  agent?.recordCustomEvent(eventName, attributes)
}

export function noticeError(error, attributes) {
  agent?.noticeError(error, attributes)
}
