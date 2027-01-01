import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { isDeepStrictEqual } from 'node:util'
import { generateToken } from '../../../shared/auth/jwt.service.js'
import { ownerScope } from '../../../shared/auth/ownership.js'
import { runInTransaction } from '../../../shared/database/transaction.js'
import { BusinessError } from '../../../shared/errors/business-error.js'
import logger from '../../../shared/observability/logger.js'
import { secondsUntilAllowed } from '../../identity/auth/domain/seconds-until-allowed.js'
import { AssistantError } from '../domain/assistant.error.js'
import {
  ACTION_LIFETIME_MS,
  MAX_MESSAGE_LENGTH,
  MESSAGE_LIMIT,
  MESSAGES,
  PASSWORD_LIMIT,
  TOKEN_LIFETIME,
} from '../domain/assistant.constants.js'

const CONVERSATION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const audit = (event, { id, userId, conversationId, type }) =>
  logger.info({ assistant: { event, actionId: id, userId, conversationId, type } }, 'Ação do assistente')

export class AssistantService {
  constructor({ actionRepository, throttleRepository, agentClient, actions }) {
    this.actionRepository = actionRepository
    this.throttleRepository = throttleRepository
    this.agentClient = agentClient
    this.actions = actions
  }

  present({ id, type, summary, status, expiresAt }) {
    const requiresPassword = Boolean(this.actions[type]?.requiresPassword)
    return { id, type, summary, status, expiresAt, requiresPassword }
  }

  async chat(user, { message, conversationId }) {
    const text = message?.trim()
    if (!text) throw new AssistantError(MESSAGES.EMPTY_MESSAGE)
    if (text.length > MAX_MESSAGE_LENGTH) throw new AssistantError(MESSAGES.MESSAGE_TOO_LONG)
    if (conversationId && !CONVERSATION_ID.test(conversationId)) {
      throw new AssistantError(MESSAGES.INVALID_CONVERSATION)
    }
    const retryAfter = await secondsUntilAllowed(this.throttleRepository, `assistant:${user.id}`, MESSAGE_LIMIT)
    if (retryAfter) throw new AssistantError(MESSAGES.TOO_MANY_MESSAGES, 429, retryAfter)

    const conversation = conversationId ?? randomUUID()
    const reply = await this.agentClient.reply({
      userId: user.id,
      sessionId: conversation,
      message: text,
      delegationToken: generateToken({ id: user.id, type: 'assistant', conversationId: conversation }, TOKEN_LIFETIME),
    })
    const pending = await this.actionRepository.listPending(user.id, conversation)
    return { conversationId: conversation, reply, actions: pending.map((action) => this.present(action)) }
  }

  async propose(user, conversationId, type, input) {
    const { params, summary } = await this.actions[type].describe(input, ownerScope(user))
    const pending = await this.discardSuperseded(
      type,
      params,
      await this.actionRepository.listPending(user.id, conversationId)
    )
    const repeated = pending.find((action) => action.type === type && isDeepStrictEqual(action.params, params))
    if (repeated) return this.present(repeated)

    const action = await this.actionRepository.create({
      userId: user.id,
      conversationId,
      type,
      params,
      summary,
      expiresAt: new Date(Date.now() + ACTION_LIFETIME_MS),
    })
    audit('proposed', action)
    return this.present(action)
  }

  async discardSuperseded(type, params, pending) {
    const subjectOf = (action, actionParams) => this.actions[action].subjectOf?.(actionParams)
    const subject = subjectOf(type, params)
    if (!subject) return pending

    const superseded = pending.filter(
      (action) =>
        subjectOf(action.type, action.params) === subject &&
        !(action.type === type && isDeepStrictEqual(action.params, params))
    )
    for (const action of superseded) {
      await this.actionRepository.decide(action.id, 'DISCARDED')
      audit('superseded', action)
    }
    return pending.filter((action) => !superseded.includes(action))
  }

  async confirm(user, id, { password } = {}) {
    const action = await this.require(user, id)
    if (action.status === 'EXECUTED') return this.present(action)
    this.requirePending(action)
    if (action.expiresAt <= new Date()) throw new AssistantError(MESSAGES.ACTION_EXPIRED, 410)
    if (this.actions[action.type].requiresPassword) await this.requirePassword(user, password)

    try {
      return await runInTransaction(async () => {
        if (!(await this.actionRepository.decide(id, 'EXECUTED'))) {
          const current = await this.require(user, id)
          if (current.status === 'EXECUTED') return this.present(current)
          throw new AssistantError(MESSAGES.ACTION_CLOSED, 409)
        }
        await this.actions[action.type].execute(action.params, ownerScope(user))
        audit('executed', action)
        return this.present(await this.require(user, id))
      })
    } catch (error) {
      if (error instanceof BusinessError && !(error instanceof AssistantError)) {
        await this.actionRepository.decide(id, 'FAILED', error.message)
        audit('failed', action)
      }
      throw error
    }
  }

  async discard(user, id) {
    const action = await this.require(user, id)
    if (action.status === 'DISCARDED') return this.present(action)
    if (!(await this.actionRepository.decide(id, 'DISCARDED'))) {
      throw new AssistantError(MESSAGES.ACTION_CLOSED, 409)
    }
    audit('discarded', action)
    return this.present(await this.require(user, id))
  }

  async requirePassword(user, password) {
    if (typeof password !== 'string' || !password) throw new AssistantError(MESSAGES.PASSWORD_REQUIRED)

    const subject = `change:${user.id}`
    const retryAfter = await secondsUntilAllowed(this.throttleRepository, subject, PASSWORD_LIMIT)
    if (retryAfter) throw new AssistantError(MESSAGES.TOO_MANY_PASSWORDS, 429, retryAfter)
    if (!(await bcrypt.compare(password, user.password))) throw new AssistantError(MESSAGES.WRONG_PASSWORD)
    await this.throttleRepository.clear(subject, PASSWORD_LIMIT.windowMs)
  }

  requirePending({ status }) {
    if (status !== 'PENDING') throw new AssistantError(MESSAGES.ACTION_CLOSED, 409)
  }

  async require(user, id) {
    const action = await this.actionRepository.find(id, user.id)
    if (!action) throw new AssistantError(MESSAGES.ACTION_NOT_FOUND, 404)
    return action
  }
}
