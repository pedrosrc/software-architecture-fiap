export const DEV_PASSWORD = 'oficina-dev-123'

export const ADMIN = { name: 'Alice Administradora', email: 'admin@dev.oficina' }

export const MECHANICS = [
  { name: 'Marcos Mecânico', email: 'marcos@dev.oficina' },
  { name: 'Paula Mecânica', email: 'paula@dev.oficina' },
]

export const RESOURCES = [
  { key: 'oil', name: 'Óleo sintético 5W40 (1 L)', description: 'Óleo para motor', price: 48.9, stock: 60 },
  { key: 'oilFilter', name: 'Filtro de óleo universal', description: 'Motores 1.0 a 2.0', price: 32, stock: 20 },
  { key: 'pads', name: 'Jogo de pastilhas dianteiras', description: 'Quatro pastilhas', price: 129.9, stock: 12 },
  { key: 'sparkPlug', name: 'Vela de ignição iridium', description: 'Unidade', price: 39.5, stock: 24 },
  { key: 'airFilter', name: 'Filtro de ar do motor', description: 'Elemento seco', price: 45, stock: 2 },
  { key: 'weight', name: 'Contrapeso de balanceamento', description: 'Unidade', price: 4.5, stock: 100 },
  { key: 'timingBelt', name: 'Kit de correia dentada', description: 'Correia e tensor', price: 219, stock: 0 },
]

export const SERVICES = [
  { key: 'oilChange', name: 'Revisão de óleo e filtro', description: 'Troca do óleo e do filtro', price: 259.9, resources: { oil: 4, oilFilter: 1 } },
  { key: 'brakes', name: 'Revisão de freios dianteiros', description: 'Troca das pastilhas e sangria', price: 340, resources: { pads: 1 } },
  { key: 'ignition', name: 'Revisão da ignição', description: 'Troca das quatro velas', price: 230, resources: { sparkPlug: 4 } },
  { key: 'intake', name: 'Limpeza da admissão', description: 'Limpeza e troca do filtro de ar', price: 180, resources: { airFilter: 1 } },
  { key: 'alignment', name: 'Alinhamento e balanceamento', description: 'Quatro rodas', price: 160, resources: { weight: 4 } },
  { key: 'timing', name: 'Substituição da correia dentada', description: 'Correia, tensor e regulagem', price: 720, resources: { timingBelt: 1 } },
]

const address = (number, neighborhood) => ({
  street: 'Rua das Oficinas',
  number,
  neighborhood,
  city: 'São Paulo',
  state: 'SP',
  zipCode: '01001000',
  country: 'Brasil',
})

const car = (make, model, year, licensePlate, index, extra) => ({
  make,
  model,
  year,
  licensePlate,
  vin: `9BWDEVSEED${String(index).padStart(7, '0')}`,
  ...extra,
})

export const CLIENTS = [
  {
    name: 'Ana Souza',
    email: 'ana@dev.oficina',
    document: '10020030169',
    phone: '11991110001',
    address: address('10', 'Centro'),
    vehicles: [car('Fiat', 'Pulse', 2023, 'DEV1A01', 1), car('Honda', 'Fit', 2017, 'DEV1A02', 2)],
    orders: [
      { plate: 'DEV1A01', description: 'Freios fazendo ruído', services: ['brakes'], steps: ['IN_DIAGNOSIS', 'WAITING_APPROVAL'] },
      { plate: 'DEV1A02', description: 'Revisão de 60 mil km', services: ['oilChange', 'ignition'], steps: ['IN_DIAGNOSIS', 'WAITING_APPROVAL', 'ACCEPTED', 'FINISHED', 'DELIVERED'], payment: 'APPROVED' },
    ],
  },
  {
    name: 'Bruno Lima',
    email: 'bruno@dev.oficina',
    document: '10020030240',
    phone: '11991110002',
    address: address('20', 'Pinheiros'),
    vehicles: [car('Volkswagen', 'Polo', 2021, 'DEV2B01', 3), car('Toyota', 'Corolla', 2019, 'DEV2B02', 4)],
    orders: [
      { plate: 'DEV2B01', description: 'Motor falhando em marcha lenta', services: ['ignition'], steps: ['IN_DIAGNOSIS', 'WAITING_APPROVAL'], sharedProposal: true },
      { plate: 'DEV2B02', description: 'Volante puxando para a direita', services: ['alignment'], steps: ['IN_DIAGNOSIS', 'WAITING_APPROVAL'], sharedProposal: true },
    ],
  },
  {
    name: 'Carla Mendes',
    email: 'carla@dev.oficina',
    document: '10020030320',
    phone: '11991110003',
    vehicles: [
      car('Chevrolet', 'Onix', 2020, 'DEV3C01', 5),
      car('Renault', 'Kwid', 2022, 'DEV3C02', 6),
      car('Ford', 'Ka', 2015, 'DEV3999', 7, { removed: true }),
    ],
    orders: [
      { plate: 'DEV3C01', description: 'Luz do óleo acesa', services: ['oilChange'], steps: [] },
      { plate: 'DEV3C02', description: 'Perda de potência em subidas', services: ['intake'], steps: ['IN_DIAGNOSIS'] },
    ],
  },
  {
    name: 'Daniel Rocha',
    email: 'daniel@dev.oficina',
    document: '10020030401',
    phone: '11991110004',
    address: address('40', 'Mooca'),
    vehicles: [car('Hyundai', 'HB20', 2018, 'DEV4D01', 8), car('Nissan', 'Kicks', 2022, 'DEV4D02', 9)],
    orders: [
      { plate: 'DEV4D01', description: 'Pedal de freio baixo', services: ['brakes'], steps: ['IN_DIAGNOSIS', 'WAITING_APPROVAL', 'ACCEPTED'], payment: 'PENDING' },
      { plate: 'DEV4D02', description: 'Troca de óleo programada', services: ['oilChange'], steps: ['IN_DIAGNOSIS', 'WAITING_APPROVAL', 'ACCEPTED', 'FINISHED'] },
    ],
  },
  {
    name: 'Elisa Prado',
    email: 'elisa@dev.oficina',
    document: '10020030592',
    phone: '11991110005',
    address: address('50', 'Lapa'),
    vehicles: [car('Jeep', 'Renegade', 2019, 'DEV5E01', 10)],
    orders: [
      { plate: 'DEV5E01', description: 'Alinhamento depois de um buraco', services: ['alignment'], steps: ['IN_DIAGNOSIS', 'WAITING_APPROVAL', 'REFUSED'] },
    ],
  },
  {
    name: 'Fábio Nunes',
    email: 'fabio@dev.oficina',
    document: '10020030673',
    phone: '11991110006',
    vehicles: [],
    orders: [],
  },
  {
    name: 'Gabriela Reis',
    email: 'gabriela@dev.oficina',
    document: '10020030754',
    phone: '11991110007',
    removed: true,
    vehicles: [],
    orders: [],
  },
  {
    name: 'Transportes Horizonte',
    email: 'frota@dev.oficina',
    document: '10203040000194',
    documentType: 'CNPJ',
    phone: '1133330000',
    address: address('900', 'Barra Funda'),
    vehicles: [car('Fiat', 'Fiorino', 2021, 'DEV8H01', 11), car('Renault', 'Master', 2020, 'DEV8H02', 12)],
    orders: [{ plate: 'DEV8H01', description: 'Revisão da frota', services: ['oilChange', 'brakes'], steps: ['CANCELLED'] }],
  },
]

export const APPOINTMENTS = [
  { plate: 'DEV1A02', services: ['oilChange'], status: 'CONFIRMED', daysAhead: 2, slot: 0 },
  { plate: 'DEV5E01', services: ['brakes'], status: 'REQUESTED', daysAhead: 3, slot: 2, notes: 'Prefiro deixar o carro cedo' },
  { plate: 'DEV8H02', services: ['alignment'], status: 'CANCELLED', daysAhead: 4, slot: 4, reason: 'Veículo em viagem' },
]

export const ACCOUNT_WITHOUT_CLIENT = { name: 'Hugo Sem Cadastro', email: 'hugo@dev.oficina' }

export const FAQS = [
  { question: 'Qual o horário de funcionamento?', answer: 'De segunda a sexta, das 8h às 18h.' },
  { question: 'Quais são as formas de pagamento?', answer: 'Pix, cartão de crédito e débito.' },
  { question: 'Vocês consertam motos?' },
]
