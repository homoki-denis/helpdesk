import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import { toNodeHandler } from 'better-auth/node'
import { auth, CLIENT_IP_HEADER } from './lib/auth.js'
import { prisma } from './lib/prisma.js'
import { requireAuth } from './middleware/requireAuth.js'
import { usersRouter } from './routes/users.js'

const app = express()
const PORT = process.env.PORT ?? 3000

// Which proxies to trust for X-Forwarded-For (Express 'trust proxy' syntax, e.g. "loopback"
// or "10.0.0.0/8"). Unset means none: req.ip is the socket address.
if (process.env.TRUST_PROXY) {
  app.set('trust proxy', process.env.TRUST_PROXY)
}

app.use(cors({ origin: process.env.CLIENT_URL ?? 'http://localhost:5173', credentials: true }))

// Better Auth must be mounted before express.json() — it reads the raw body.
// Better Auth reads the client IP (for rate limiting) from this header, so always overwrite
// whatever the client sent with the address Express resolved.
app.use('/api/auth', (req, _res, next) => {
  req.headers[CLIENT_IP_HEADER] = req.ip ?? req.socket.remoteAddress ?? ''
  next()
})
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

app.use('/api/users', usersRouter)

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})
