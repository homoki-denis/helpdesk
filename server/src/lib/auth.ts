import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { Role } from '../generated/prisma/enums.js'
import { prisma } from './prisma.js'

// Header set by our own Express middleware (see index.ts) from req.ip. Any value the
// client sends is overwritten, so it cannot be spoofed to dodge or abuse rate limits.
export const CLIENT_IP_HEADER = 'x-helpdesk-client-ip'

const isProduction = process.env.NODE_ENV === 'production'

// Session cookies only get the Secure flag when the base URL is https.
if (isProduction && !process.env.BETTER_AUTH_URL?.startsWith('https://')) {
  throw new Error('BETTER_AUTH_URL must be an https:// URL in production')
}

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
  // Production only, so dev and e2e test runs can sign in repeatedly. Better Auth's built-in
  // rules already apply a stricter limit to /sign-in/email. In-memory storage is fine
  // for a single server instance; switch to 'database' if we ever run several.
  rateLimit: {
    enabled: isProduction,
    storage: 'memory',
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders: [CLIENT_IP_HEADER],
    },
  },
})
