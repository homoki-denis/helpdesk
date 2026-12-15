import { accounts, expect, SESSION_COOKIE, signInViaApi, test } from './fixtures'

// Each test's `request` fixture is a fresh API context with its own cookie jar.

test.describe('GET /api/me', () => {
  test('returns 401 without a session', async ({ request }) => {
    const res = await request.get('/api/me')

    expect(res.status()).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  for (const role of ['admin', 'agent'] as const) {
    test(`returns the ${role} with their role and no sensitive fields`, async ({ request }) => {
      await signInViaApi(request, role)

      const res = await request.get('/api/me')

      expect(res.status()).toBe(200)
      const user = await res.json()
      expect(user).toMatchObject({
        email: accounts[role].email,
        name: accounts[role].name,
        role,
      })
      expect(typeof user.id).toBe('string')
      for (const key of Object.keys(user)) {
        expect(key).not.toMatch(/password|hash|token|secret/i)
      }
      expect(JSON.stringify(user)).not.toContain(accounts[role].password)
    })
  }

  test('returns 401 for a forged session cookie', async ({ request }) => {
    const res = await request.get('/api/me', {
      headers: { Cookie: `${SESSION_COOKIE}=forged-token.forged-signature` },
    })

    expect(res.status()).toBe(401)
  })

  test('returns 401 for a real session token with a tampered signature', async ({
    request,
    playwright,
    baseURL,
  }) => {
    await signInViaApi(request, 'agent')
    const { cookies } = await request.storageState()
    const value = decodeURIComponent(cookies.find((c) => c.name === SESSION_COOKIE)!.value)
    const [token] = value.split('.')
    expect(token).toBeTruthy()

    const attacker = await playwright.request.newContext({ baseURL })
    try {
      const res = await attacker.get('/api/me', {
        headers: { Cookie: `${SESSION_COOKIE}=${encodeURIComponent(`${token}.AAAAAAAAAAAAAAAA`)}` },
      })
      expect(res.status()).toBe(401)
    } finally {
      await attacker.dispose()
    }
  })
})

test.describe('Sign-in API', () => {
  test('wrong password returns 401 and sets no session cookie', async ({ request }) => {
    const res = await request.post('/api/auth/sign-in/email', {
      data: { email: accounts.agent.email, password: 'wrong-password' },
    })

    expect(res.status()).toBe(401)
    const { cookies } = await request.storageState()
    expect(cookies.find((c) => c.name === SESSION_COOKIE)).toBeUndefined()
    expect((await request.get('/api/me')).status()).toBe(401)
  })

})

test.describe('CSRF / Origin check', () => {
  // Known gap: Better Auth turns its Origin check OFF by default when NODE_ENV=test
  // (`skipOriginCheck: isTest()` in better-auth's create-context), and server/src/lib/auth.ts
  // doesn't override it, so the e2e server accepts cookie-authenticated POSTs from any Origin.
  // Production (NODE_ENV=production) keeps the check on. Setting
  // `advanced: { disableOriginCheck: false }` in auth.ts would make this test pass; remove
  // test.fail() then.
  test.fail('rejects a cookie-authenticated auth POST from an untrusted Origin', async ({
    request,
  }) => {
    await signInViaApi(request, 'agent')

    // Sign-out is harmless to replay: it only affects this test's own session.
    const res = await request.post('/api/auth/sign-out', {
      data: {},
      headers: { Origin: 'http://evil.example' },
    })

    expect(res.status()).toBe(403)
    expect((await request.get('/api/me')).status()).toBe(200)
  })
})

test.describe('Public sign-up is disabled', () => {
  test('POST /api/auth/sign-up/email is rejected and creates no account', async ({ request }) => {
    const email = `signup-${Date.now()}@example.com`
    const password = 'password123'

    const res = await request.post('/api/auth/sign-up/email', {
      data: { email, password, name: 'Intruder' },
    })

    expect(res.ok()).toBe(false)
    expect(res.status()).toBe(404)
    expect((await request.get('/api/me')).status()).toBe(401)

    const signIn = await request.post('/api/auth/sign-in/email', { data: { email, password } })
    expect(signIn.status()).toBe(401)
  })

  test('sign-up cannot be used to create an admin', async ({ request }) => {
    const email = `signup-admin-${Date.now()}@example.com`
    const password = 'password123'

    const res = await request.post('/api/auth/sign-up/email', {
      data: { email, password, name: 'Intruder', role: 'admin' },
    })

    expect(res.ok()).toBe(false)
    const signIn = await request.post('/api/auth/sign-in/email', { data: { email, password } })
    expect(signIn.status()).toBe(401)
  })
})

test.describe('Role cannot be self-assigned', () => {
  test('agent cannot promote themselves to admin via update-user', async ({ request }) => {
    await signInViaApi(request, 'agent')

    const res = await request.post('/api/auth/update-user', { data: { role: 'admin' } })

    expect(res.status()).toBe(400)
    const me = await (await request.get('/api/me')).json()
    expect(me.role).toBe('agent')
  })

  test('update-user requires a session', async ({ request }) => {
    const res = await request.post('/api/auth/update-user', { data: { role: 'admin' } })

    expect(res.status()).toBe(401)
  })
})

test.describe('Sign-out API', () => {
  test('sign-out ends the session for that client', async ({ request }) => {
    await signInViaApi(request, 'agent')
    expect((await request.get('/api/me')).status()).toBe(200)

    const res = await request.post('/api/auth/sign-out', { data: {} })

    expect(res.ok()).toBe(true)
    expect((await request.get('/api/me')).status()).toBe(401)
  })
})
