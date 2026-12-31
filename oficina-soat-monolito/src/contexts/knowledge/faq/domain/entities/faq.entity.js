export class Faq {
  constructor({ id, question, answer, status, createdAt, updatedAt } = {}) {
    this.id = id
    this.question = question
    this.answer = answer
    this.status = status
    this.createdAt = createdAt
    this.updatedAt = updatedAt
  }
}
