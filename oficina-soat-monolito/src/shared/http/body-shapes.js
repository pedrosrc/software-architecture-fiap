import { either, nullable } from './middlewares/validate-body.js'

const credentials = { email: 'string', name: 'string', password: 'string' }

const address = {
  street: 'string',
  number: 'string',
  complement: nullable('string'),
  neighborhood: 'string',
  city: 'string',
  state: 'string',
  zipCode: 'string',
  country: 'string',
}

const client = {
  phone: 'string',
  document: 'string',
  documentType: 'string',
  user: credentials,
  address: nullable(address),
  name: 'string',
  email: 'string',
  password: 'string',
}

const vehicle = {
  make: 'string',
  model: 'string',
  year: 'positiveInteger',
  vin: 'string',
  licensePlate: 'string',
  clientId: 'string',
}

const catalogItem = { name: 'string', description: 'string', price: 'number' }

const serviceResource = { resourceId: 'string', quantity: 'positiveInteger' }

export const shapes = {
  faq: { question: 'string', answer: nullable('string') },
  login: { identifier: 'string', email: 'string', password: 'string' },
  register: { ...credentials, role: 'string', phone: 'string', document: 'string', address: nullable(address) },
  ownClient: { phone: 'string', document: 'string', address: nullable(address) },
  passwordForgot: { identifier: 'string' },
  passwordReset: { token: 'string', password: 'string' },
  passwordChange: { currentPassword: 'string', newPassword: 'string' },
  refresh: { refresh_token: 'string' },
  userUpdate: { ...credentials, role: 'string', status: 'string' },
  client,
  document: { document: 'string' },
  mechanic: { user: credentials, ...credentials },
  vehicle,
  resource: catalogItem,
  serviceCreate: { ...catalogItem, resources: [serviceResource] },
  serviceUpdate: { ...catalogItem, resources: [either('string', serviceResource)] },
  stockTransaction: { items: [{ resourceId: 'string', quantity: 'positiveInteger', type: 'string' }] },
  serviceOrder: {
    description: 'string',
    vehicleId: 'string',
    mechanicId: nullable('string'),
    services: ['string'],
    createProposal: 'boolean',
  },
  fullServiceOrder: {
    description: 'string',
    mechanicId: nullable('string'),
    serviceIds: ['string'],
    client,
    vehicle,
  },
  appointment: { vehicleId: 'string', serviceIds: ['string'], scheduledAt: 'string', notes: nullable('string') },
  appointmentCancellation: { reason: nullable('string') },
  assistantMessage: { message: 'string', conversationId: nullable('string') },
  budgetRefusal: { reason: nullable('string') },
  emailConfirmation: { token: 'string' },
  emailChange: { email: 'string' },
  profileChange: { name: 'string', phone: 'string', address },
  appointmentCheckIn: { mechanicId: nullable('string'), description: nullable('string') },
  mechanicAssignment: { mechanicId: 'string' },
  statusChange: { status: 'string' },
  proposal: { title: 'string', description: 'string', clientId: 'string', serviceOrders: ['string'] },
  proposalUpdate: { title: 'string', description: 'string', serviceOrders: ['string'] },
  decision: { status: 'string', observation: nullable('string') },
  clientDecision: {
    status: 'string',
    reason: nullable('string'),
    total: 'number',
    orders: [{ id: 'string', serviceIds: ['string'] }],
  },
}
