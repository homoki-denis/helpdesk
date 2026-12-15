import { accounts, expect, SESSION_COOKIE, test } from './fixtures'

test.describe('Session persistence', () => {
  test('session survives a page reload', async ({ agentPage: page }) => {
    await page.goto('/')
    const welcome = page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })
    await expect(welcome).toBeVisible()

    await page.reload()

    await expect(page).toHaveURL(/\/$/)
    await expect(welcome).toBeVisible()
  })

  test('session is shared with a new tab in the same browser context', async ({
    agentPage: page,
  }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()

    const tab = await page.context().newPage()
    await tab.goto('/')

    await expect(tab).toHaveURL(/\/$/)
    await expect(tab.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()
  })

  test('session is not shared with a separate browser context', async ({
    agentPage: page,
    browser,
  }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()

    const other = await browser.newContext()
    try {
      const otherPage = await other.newPage()
      await otherPage.goto('/')
      await expect(otherPage).toHaveURL(/\/login$/)
    } finally {
      await other.close()
    }
  })

  test('session cookie is HttpOnly', async ({ agentPage: page }) => {
    const cookies = await page.context().cookies()
    const session = cookies.find((c) => c.name === SESSION_COOKIE)
    expect(session, `${SESSION_COOKIE} cookie should be set`).toBeDefined()
    expect(session!.httpOnly).toBe(true)
    expect(session!.sameSite).toBe('Lax')
  })
})

test.describe('Sign-out', () => {
  test('signs out to /login and protected routes then redirect to /login', async ({
    adminPage: page,
  }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.admin.name}` })).toBeVisible()

    await page.getByRole('button', { name: 'Sign out' }).click()

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    expect((await page.request.get('/api/me')).status()).toBe(401)

    for (const path of ['/', '/users']) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/login$/)
    }
  })

  test('Back after sign-out does not reveal protected content', async ({ adminPage: page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.admin.name}` })).toBeVisible()
    await page.getByRole('link', { name: 'Users' }).click()
    await expect(page).toHaveURL(/\/users$/)

    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/login$/)

    await page.goBack()

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: /Welcome/ })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeHidden()
  })

  test('sign-out revokes the session on the server, not just the cookie', async ({
    agentPage: page,
    playwright,
    baseURL,
  }) => {
    const token = (await page.context().cookies()).find((c) => c.name === SESSION_COOKIE)?.value
    expect(token).toBeTruthy()

    await page.goto('/')
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/login$/)

    // Replay the old cookie from a fresh client: it must no longer be accepted.
    const replay = await playwright.request.newContext({ baseURL })
    try {
      const res = await replay.get('/api/me', {
        headers: { Cookie: `${SESSION_COOKIE}=${token}` },
      })
      expect(res.status()).toBe(401)
    } finally {
      await replay.dispose()
    }
  })

  test('signing out in one tab signs out other tabs on their next navigation', async ({
    agentPage: page,
  }) => {
    await page.goto('/')
    const tab = await page.context().newPage()
    await tab.goto('/')
    await expect(tab.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()

    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/login$/)

    await tab.reload()
    await expect(tab).toHaveURL(/\/login$/)
  })
})
