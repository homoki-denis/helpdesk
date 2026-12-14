import type { NextFunction, Request, Response } from 'express'
import { Role } from '../generated/prisma/enums.js'
import { requireAuth } from './requireAuth.js'

// Server-side admin check. Client-side guards (AdminRoute, hidden nav links) are UI only.
// Use it alone: it runs requireAuth first.
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (res.locals.user?.role !== Role.admin) {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    next()
  })
}
