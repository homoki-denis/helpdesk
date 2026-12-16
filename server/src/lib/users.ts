import { randomUUID } from 'node:crypto'
import { Prisma } from '../generated/prisma/client.js'
import type { Role } from '../generated/prisma/enums.js'
import { auth } from './auth.js'
import { prisma } from './prisma.js'

// The only user fields that may ever leave the server.
export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} as const

export class EmailTakenError extends Error {
  constructor(email: string) {
    super(`A user with email ${email} already exists`)
    this.name = 'EmailTakenError'
  }
}

export class InvalidPasswordError extends Error {
  constructor(min: number, max: number) {
    super(`Password must be ${min}-${max} characters`)
    this.name = 'InvalidPasswordError'
  }
}

interface NewUser {
  name: string
  email: string
  password: string
  role: Role
}

// Public sign-up is disabled, so accounts are created here (seed script and admin endpoint).
// The password is hashed with Better Auth's own hasher so its email/password sign-in can verify
// it. User and credential account are written in one nested create, so a failure can never
// leave a user without a password.
export async function createUserWithPassword({ name, email, password, role }: NewUser) {
  const ctx = await auth.$context
  const { minPasswordLength, maxPasswordLength } = ctx.password.config
  if (password.length < minPasswordLength || password.length > maxPasswordLength) {
    throw new InvalidPasswordError(minPasswordLength, maxPasswordLength)
  }

  const normalizedEmail = email.trim().toLowerCase()
  const hash = await ctx.password.hash(password)
  const userId = randomUUID()

  try {
    return await prisma.user.create({
      data: {
        id: userId,
        name: name.trim(),
        email: normalizedEmail,
        emailVerified: true,
        role,
        accounts: {
          create: {
            id: randomUUID(),
            providerId: 'credential',
            accountId: userId,
            password: hash,
          },
        },
      },
      select: publicUserSelect,
    })
  } catch (error) {
    // Unique constraint on email: also covers two concurrent requests for the same address.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new EmailTakenError(normalizedEmail)
    }
    throw error
  }
}
