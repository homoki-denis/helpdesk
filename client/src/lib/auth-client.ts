import { createAuthClient } from 'better-auth/react'
import { inferAdditionalFields } from 'better-auth/client/plugins'

// Same origin: Vite proxies /api to the server, so the default base path (/api/auth) works.
export const authClient = createAuthClient({
  // Mirror the server's additional user fields so session.user.role is typed.
  plugins: [
    inferAdditionalFields({
      user: {
        role: { type: ['admin', 'agent'], input: false },
      },
    }),
  ],
})
