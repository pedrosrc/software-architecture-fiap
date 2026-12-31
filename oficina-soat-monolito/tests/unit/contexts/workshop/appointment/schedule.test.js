import { dayRange, isBookable, parseDate, parseInstant, slotsOfDay } from '../../../../../src/contexts/workshop/appointment/domain/schedule.js'

const settings = { openHour: 8, closeHour: 18, slotsPerHour: 2, horizonDays: 60 }
const now = new Date('2027-01-04T12:00:00-03:00')
const bookable = (value) => isBookable(new Date(value), now, settings)

describe('agenda da oficina', () => {
  it('aceita horas cheias em dias úteis, no fuso da oficina', () => {
    expect(bookable('2027-01-05T08:00:00-03:00')).toBe(true)
    expect(bookable('2027-01-05T20:00:00Z')).toBe(true)
    expect(bookable('2027-01-05T17:00:00-03:00')).toBe(true)
  })

  it.each([
    ['antes de abrir', '2027-01-05T07:00:00-03:00'],
    ['na hora de fechar', '2027-01-05T18:00:00-03:00'],
    ['fora da hora cheia', '2027-01-05T09:30:00-03:00'],
    ['no sábado', '2027-01-09T09:00:00-03:00'],
    ['no domingo', '2027-01-10T09:00:00-03:00'],
    ['no passado', '2027-01-04T11:00:00-03:00'],
    ['além do horizonte', '2027-04-05T09:00:00-03:00'],
  ])('recusa horário %s', (_, value) => {
    expect(bookable(value)).toBe(false)
  })

  it('lista só os horários que ainda não passaram', () => {
    const slots = slotsOfDay(parseDate('2027-01-04'), now, settings).map((slot) => slot.toISOString())

    expect(slots).toEqual(['13', '14', '15', '16', '17'].map((hour) => `2027-01-04T${Number(hour) + 3}:00:00.000Z`))
  })

  it('delimita o dia no fuso da oficina', () => {
    expect(dayRange(parseDate('2027-01-05'))).toEqual({
      gte: new Date('2027-01-05T03:00:00Z'),
      lt: new Date('2027-01-06T03:00:00Z'),
    })
  })

  it('só aceita data e horário sem ambiguidade', () => {
    expect(parseDate('2027-02-30')).toBeNull()
    expect(parseDate('05/01/2027')).toBeNull()
    expect(parseInstant('2027-01-05T09:00:00')).toBeNull()
    expect(parseInstant('amanhã')).toBeNull()
    expect(parseInstant('2027-01-05T09:00:00-03:00')).toEqual(new Date('2027-01-05T12:00:00Z'))
  })

  it('usa o expediente padrão e permite configurá-lo', () => {
    const tuesday = parseDate('2027-01-05')

    expect(slotsOfDay(tuesday, now)).toHaveLength(10)
    process.env.SCHEDULE_CLOSE_HOUR = '12'
    expect(slotsOfDay(tuesday, now)).toHaveLength(4)
    delete process.env.SCHEDULE_CLOSE_HOUR
  })
})
