import 'dotenv/config'
import { Role } from './generated/prisma/enums.js'
import { prisma } from './lib/prisma.js'
import { createUserWithPassword, EmailTakenError } from './lib/users.js'

async function seedUser(email: string, password: string, name: string, role: Role) {
  try {
    await createUserWithPassword({ name, email, password, role })
    console.log(`Created ${role} ${email}`)
  } catch (error) {
    if (error instanceof EmailTakenError) {
      console.log(`${role} ${email} already exists, skipping`)
      return
    }
    throw error
  }
}

const { SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SEED_AGENT_EMAIL, SEED_AGENT_PASSWORD } = process.env

if (!SEED_ADMIN_EMAIL || !SEED_ADMIN_PASSWORD) {
  throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set')
}

await seedUser(SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, process.env.SEED_ADMIN_NAME ?? 'Admin', Role.admin)

// Optional dev agent account with a known password: never create it in production.
if (SEED_AGENT_EMAIL && SEED_AGENT_PASSWORD) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed the dev agent account when NODE_ENV=production')
  }
  await seedUser(SEED_AGENT_EMAIL, SEED_AGENT_PASSWORD, process.env.SEED_AGENT_NAME ?? 'Agent', Role.agent)
}

await prisma.$disconnect()
