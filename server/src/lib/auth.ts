import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { Role } from '../generated/prisma/enums.js'
import { prisma } from './prisma.js'

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },
  user: {
    additionalFields: {
      role: {
        type: [Role.admin, Role.agent],
        defaultValue: Role.agent,
        input: false,
      },
    },
  },
  // Accounts are created by admins only; remove the public sign-up route entirely.
  disabledPaths: ['/sign-up/email'],
  trustedOrigins: [process.env.CLIENT_URL ?? 'http://localhost:5173'],
})
