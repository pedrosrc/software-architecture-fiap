export const ACTIVE_STATUSES = ['REQUESTED', 'CONFIRMED']
export const OCCUPYING_STATUSES = [...ACTIVE_STATUSES, 'COMPLETED']
export const APPOINTMENT_STATUSES = [...OCCUPYING_STATUSES, 'CANCELLED']

export const MAX_TEXT_LENGTH = 500

export const MESSAGES = {
  NOT_FOUND: 'Agendamento não encontrado',
  VEHICLE_NOT_FOUND: 'Veículo não encontrado',
  SERVICES_REQUIRED: 'Escolha ao menos um serviço, sem repetições',
  SERVICE_UNAVAILABLE: 'Um dos serviços escolhidos não está disponível',
  INVALID_DATE: 'Informe a data no formato AAAA-MM-DD',
  INVALID_TIME: 'Informe o horário em ISO 8601 com fuso, como 2027-01-05T09:00:00-03:00',
  OUTSIDE_HOURS: 'Horário fora do atendimento da oficina',
  SLOT_FULL: 'Não há mais vagas nesse horário',
  VEHICLE_BUSY: 'Este veículo já tem um agendamento ativo',
  NOT_CANCELLABLE: 'Este agendamento não pode mais ser cancelado',
  NOT_CONFIRMABLE: 'Só um agendamento solicitado pode ser confirmado',
  NOT_CHECKABLE: 'Só um agendamento confirmado pode abrir a ordem de serviço',
  INVALID_STATUS: 'Situação de agendamento inválida',
  TEXT_TOO_LONG: `O texto deve ter até ${MAX_TEXT_LENGTH} caracteres`,
}
