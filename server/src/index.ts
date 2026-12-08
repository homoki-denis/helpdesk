import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import { toNodeHandler } from 'better-auth/node'
import { auth } from './lib/auth.js'
import { prisma } from './lib/prisma.js'
import { requireAuth } from './middleware/requireAuth.js'

const app = express()
const PORT = process.env.PORT ?? 3000

app.use(cors({ origin: process.env.CLIENT_URL ?? 'http://localhost:5173', credentials: true }))

// Better Auth must be mounted before express.json() — it reads the raw body.
app.all('/api/auth/*', toNodeHandler(auth))

app.use(express.json())

app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.json({ status: 'ok', db: 'connected' })
  } catch {
    res.status(500).json({ status: 'ok', db: 'disconnected' })
  }
})

app.get('/api/me', requireAuth, (_req, res) => {
  res.json(res.locals.user)
})

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})
