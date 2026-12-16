import { Router } from 'express'
import { z } from 'zod'
import { Role } from '../generated/prisma/enums.js'
import { prisma } from '../lib/prisma.js'
import {
  createUserWithPassword,
  EmailTakenError,
  InvalidPasswordError,
  publicUserSelect,
} from '../lib/users.js'
import { requireAdmin } from '../middleware/requireAdmin.js'

export const usersRouter = Router()

// Admin only. Explicit select so password hashes, sessions etc. can never leak, even if
// fields are added to User later.
usersRouter.get('/', requireAdmin, async (_req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: publicUserSelect,
      orderBy: { createdAt: 'asc' },
    })
    res.json({ users })
  } catch (error) {
    console.error('Failed to load users', error)
    res.status(500).json({ error: 'Failed to load users' })
  }
})

// Keep in sync with the client schema in client/src/pages/CreateUserDialog.tsx.
const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100, 'Name must be at most 100 characters'),
  email: z.string().trim().pipe(z.email('Enter a valid email address')),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters'),
})

// Admin only. New users are always agents: the role is never read from the request body.
usersRouter.post('/', requireAdmin, async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid input', fields: z.flattenError(parsed.error).fieldErrors })
    return
  }

  try {
    const user = await createUserWithPassword({ ...parsed.data, role: Role.agent })
    res.status(201).json({ user })
  } catch (error) {
    if (error instanceof EmailTakenError) {
      res.status(409).json({ error: 'A user with this email already exists' })
      return
    }
    if (error instanceof InvalidPasswordError) {
      res.status(400).json({ error: 'Invalid input', fields: { password: [error.message] } })
      return
    }
    console.error('Failed to create user', error)
    res.status(500).json({ error: 'Failed to create user' })
  }
})
