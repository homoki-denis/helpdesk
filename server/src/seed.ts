import 'dotenv/config'
import { Role } from './generated/prisma/enums.js'
import { auth } from './lib/auth.js'
import { prisma } from './lib/prisma.js'

const email = process.env.SEED_ADMIN_EMAIL
const password = process.env.SEED_ADMIN_PASSWORD
const name = process.env.SEED_ADMIN_NAME ?? 'Admin'

if (!email || !password) {
  throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set')
}

// Public sign-up is disabled, so create the admin directly via Better Auth internals.
const ctx = await auth.$context

if (await ctx.internalAdapter.findUserByEmail(email)) {
  console.log(`Admin ${email} already exists, skipping`)
} else {
  const hash = await ctx.password.hash(password)
  const user = await ctx.internalAdapter.createUser(
    {
      email: email.toLowerCase(),
      name,
      emailVerified: true,
      role: Role.admin,
    },
    { method: 'email-password' },
  )
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: 'credential',
    accountId: user.id,
    password: hash,
  })
  console.log(`Created admin ${email}`)
}

await prisma.$disconnect()
