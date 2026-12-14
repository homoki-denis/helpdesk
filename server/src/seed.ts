import 'dotenv/config'
import { Role } from './generated/prisma/enums.js'
import { auth } from './lib/auth.js'
import { prisma } from './lib/prisma.js'

// Public sign-up is disabled, so create users directly via Better Auth internals.
const ctx = await auth.$context

const { minPasswordLength, maxPasswordLength } = ctx.password.config

async function seedUser(email: string, password: string, name: string, role: Role) {
  // We hash directly below, which skips Better Auth's own password checks, so enforce them here.
  if (password.length < minPasswordLength || password.length > maxPasswordLength) {
    throw new Error(
      `Password for ${email} must be ${minPasswordLength}-${maxPasswordLength} characters`,
    )
  }
  if (await ctx.internalAdapter.findUserByEmail(email)) {
    console.log(`${role} ${email} already exists, skipping`)
    return
  }
  const hash = await ctx.password.hash(password)
  const user = await ctx.internalAdapter.createUser(
    { email: email.toLowerCase(), name, emailVerified: true, role },
    { method: 'email-password' },
  )
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: 'credential',
    accountId: user.id,
    password: hash,
  })
  console.log(`Created ${role} ${email}`)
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
