import bcrypt from 'bcryptjs'
import { PrismaClient } from './generated/prisma/index.js'

const MINIMUM_PASSWORD_LENGTH = 8

async function seedAdmin(prisma) {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD

  if (!email && !password) {
    console.log('ADMIN_EMAIL e ADMIN_PASSWORD não informados; nenhum administrador criado.')
    return
  }
  if (!email || !password || password.length < MINIMUM_PASSWORD_LENGTH) {
    throw new Error(`Informe ADMIN_EMAIL e ADMIN_PASSWORD (mínimo de ${MINIMUM_PASSWORD_LENGTH} caracteres).`)
  }

  const [existing] = await prisma.$queryRaw`
    SELECT "role" FROM "User" WHERE LOWER(REGEXP_REPLACE("email", '^\\s+|\\s+$', '', 'g')) = ${email} LIMIT 1`
  if (existing) {
    console.log(`Usuário do administrador já existe com o perfil ${existing.role}; nada alterado.`)
    return
  }

  await prisma.user.create({
    data: {
      email,
      name: process.env.ADMIN_NAME || 'Administrador',
      password: await bcrypt.hash(password, 10),
      role: 'ADMIN',
    },
  })
  console.log('Administrador criado.')
}

const prisma = new PrismaClient()

try {
  await seedAdmin(prisma)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
