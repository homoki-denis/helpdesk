import { createAuthClient } from 'better-auth/react'

// Same origin: Vite proxies /api to the server, so the default base path (/api/auth) works.
export const authClient = createAuthClient()
