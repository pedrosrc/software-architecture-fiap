export class BusinessError extends Error {
  constructor(errors) {
    const list = Array.isArray(errors) ? errors : [errors]
    super(list.join(', '))
    this.name = 'BusinessError'
    this.errors = list
  }
}
