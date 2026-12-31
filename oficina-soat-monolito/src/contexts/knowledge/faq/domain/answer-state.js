import { FaqStatus } from './constants/faq.constants.js'

export function answerState(answer) {
  if (typeof answer !== 'string' || answer.trim() === '') {
    return { answer: null, status: FaqStatus.PENDING }
  }
  return { answer, status: FaqStatus.ANSWERED }
}
