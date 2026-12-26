import { EventEmitter } from 'events'
import { transactionContext } from '../database/context.js'

class EventBus extends EventEmitter {}

const eventBus = new EventBus()

export function publishAfterCommit(eventName, payload) {
  const store = transactionContext.getStore()
  const publish = () => eventBus.emit(eventName, payload)
  if (store) store.afterCommitCallbacks.push(publish)
  else publish()
}

export default eventBus
