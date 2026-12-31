import { answerState } from '../../../../../src/contexts/knowledge/faq/domain/answer-state.js';

describe('answerState', () => {
  it('marca como ANSWERED quando há resposta preenchida', () => {
    expect(answerState('Sim')).toEqual({ answer: 'Sim', status: 'ANSWERED' });
  });

  it.each([undefined, null, '', '   '])('marca como PENDING e grava null para resposta %p', (answer) => {
    expect(answerState(answer)).toEqual({ answer: null, status: 'PENDING' });
  });
});
