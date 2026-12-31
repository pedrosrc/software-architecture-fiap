import { ensureDevelopmentDatabase } from './guard.js'

try {
  ensureDevelopmentDatabase(process.env)
  const { seedDevelopmentData } = await import('./seed.js')
  const { default: prisma } = await import('../../src/shared/database/prisma.js')
  try {
    await seedDevelopmentData()
    console.log('Dados de desenvolvimento prontos. As credenciais estão em prisma/dev-seed/README.md.')
  } finally {
    await prisma.$disconnect()
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
