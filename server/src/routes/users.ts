import { Router } from 'express'
import { prisma } from '../lib/prisma.js'
import { requireAdmin } from '../middleware/requireAdmin.js'

export const usersRouter = Router()

// Admin only. Explicit select so password hashes, sessions etc. can never leak, even if
// fields are added to User later.
usersRouter.get('/', requireAdmin, async (_req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    })
    res.json({ users })
  } catch (error) {
    console.error('Failed to load users', error)
    res.status(500).json({ error: 'Failed to load users' })
  }
})
