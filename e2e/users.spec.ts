import {
  accounts,
  expect,
  holdRequests,
  loadingStatus,
  signInViaApi,
  test,
  type Role,
} from './fixtures'

interface UserListItem {
  id: string
  name: string
  email: string
  role: Role
  createdAt: string
}

const USER_KEYS = ['createdAt', 'email', 'id', 'name', 'role']

// Each test's `request` fixture is a fresh API context with its own cookie jar.
test.describe('GET /api/users', () => {
  test('returns 401 without a session', async ({ request }) => {
    const res = await request.get('/api/users')

    expect(res.status()).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  test('returns 403 Forbidden for an agent', async ({ request }) => {
    await signInViaApi(request, 'agent')

    const res = await request.get('/api/users')

    expect(res.status()).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
  })

  test('returns both seeded accounts with their roles for an admin', async ({ request }) => {
    await signInViaApi(request, 'admin')

    const res = await request.get('/api/users')

    expect(res.status()).toBe(200)
    const { users } = (await res.json()) as { users: UserListItem[] }
    expect(Array.isArray(users)).toBe(true)
    for (const role of ['admin', 'agent'] as const) {
      expect(users).toContainEqual(
        expect.objectContaining({ email: accounts[role].email, name: accounts[role].name, role }),
      )
    }
  })

  test('returns only id, name, email, role and createdAt for each user', async ({ request }) => {
    await signInViaApi(request, 'admin')

    const res = await request.get('/api/users')
    const body = await res.json()

    expect(Object.keys(body)).toEqual(['users'])
    expect(body.users.length).toBeGreaterThan(0)
    for (const user of body.users as UserListItem[]) {
      expect(Object.keys(user).sort()).toEqual(USER_KEYS)
      expect(typeof user.id).toBe('string')
      expect(['admin', 'agent']).toContain(user.role)
      expect(Number.isNaN(Date.parse(user.createdAt))).toBe(false)
    }
    const raw = JSON.stringify(body)
    expect(raw).not.toMatch(/password|hash|token|session|secret/i)
    expect(raw).not.toContain(accounts.admin.password)
  })

  test('orders users by createdAt ascending', async ({ request }) => {
    await signInViaApi(request, 'admin')

    const { users } = (await (await request.get('/api/users')).json()) as { users: UserListItem[] }

    const times = users.map((u) => Date.parse(u.createdAt))
    expect(times).toEqual([...times].sort((a, b) => a - b))
    // The seed creates the admin before the agent.
    const emails = users.map((u) => u.email)
    expect(emails.indexOf(accounts.admin.email)).toBeLessThan(emails.indexOf(accounts.agent.email))
  })
})

test.describe('Users page (admin)', () => {
  test('opens from the Users nav link and shows the table', async ({ adminPage: page }) => {
    await page.goto('/')

    await page.getByRole('navigation').getByRole('link', { name: 'Users' }).click()

    await expect(page).toHaveURL(/\/users$/)
    await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible()
    await expect(page.getByRole('table')).toBeVisible()
  })

  test('shows the Name, Email, Role and Created column headers', async ({ adminPage: page }) => {
    await page.goto('/users')

    await expect(page.getByRole('columnheader')).toHaveText(['Name', 'Email', 'Role', 'Created'])
  })

  for (const [role, badge] of [
    ['admin', 'Admin'],
    ['agent', 'Agent'],
  ] as const) {
    test(`shows a row for the seeded ${role} with name, email and "${badge}" badge`, async ({
      adminPage: page,
    }) => {
      await page.goto('/users')

      const row = page.getByRole('row').filter({ hasText: accounts[role].email })
      await expect(row).toHaveCount(1)
      await expect(row.getByRole('cell')).toHaveText([
        accounts[role].name,
        accounts[role].email,
        badge,
        /\d/,
      ])
    })
  }

  test('shows a user count matching the API and rows in API order', async ({
    adminPage: page,
  }) => {
    const res = await page.request.get('/api/users')
    expect(res.status()).toBe(200)
    const { users } = (await res.json()) as { users: UserListItem[] }

    await page.goto('/users')

    const countText = `${users.length} ${users.length === 1 ? 'user' : 'users'}`
    await expect(page.getByText(countText, { exact: true })).toBeVisible()
    // Skip the header row.
    const bodyRows = page.getByRole('row').filter({ has: page.getByRole('cell') })
    await expect(bodyRows).toHaveCount(users.length)
    await expect(bodyRows.locator('td:nth-child(2)')).toHaveText(users.map((u) => u.email))
  })

  test('shows a skeleton status region instead of the table until the users arrive', async ({
    adminPage: page,
  }) => {
    const release = await holdRequests(page, '**/api/users')

    await page.goto('/users')

    const skeleton = loadingStatus(page, 'Loading users…')
    await expect(skeleton).toBeVisible()
    await expect(skeleton.locator('[data-slot="skeleton"]').first()).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)
    await expect(page.getByText(/^\d+ users?$/)).toHaveCount(0)

    release()

    await expect(page.getByRole('table')).toBeVisible()
    await expect(skeleton).toHaveCount(0)
    await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(0)
  })

  test('shows an error alert when the users request fails', async ({ adminPage: page }) => {
    await page.route('**/api/users', (route) =>
      route.fulfill({ status: 500, json: { error: 'Failed to load users' } }),
    )

    await page.goto('/users')

    await expect(page.getByRole('alert')).toHaveText('Failed to load users. Please try again.')
    await expect(page.getByRole('table')).toBeHidden()
    await expect(loadingStatus(page, 'Loading users…')).toHaveCount(0)
    await expect(page.getByText(/^\d+ users?$/)).toBeHidden()
  })

  test('shows an error alert when the users request fails at the network level', async ({
    adminPage: page,
  }) => {
    await page.route('**/api/users', (route) => route.abort('failed'))

    await page.goto('/users')

    await expect(page.getByRole('alert')).toHaveText('Failed to load users. Please try again.')
    await expect(page.getByRole('table')).toBeHidden()
  })

  test('shows "No users found." for an empty list', async ({ adminPage: page }) => {
    await page.route('**/api/users', (route) => route.fulfill({ json: { users: [] } }))

    await page.goto('/users')

    await expect(page.getByText('No users found.')).toBeVisible()
    await expect(page.getByText('0 users', { exact: true })).toBeVisible()
    await expect(page.getByRole('table')).toBeHidden()
  })

  test('uses the singular "1 user" for a single user', async ({ adminPage: page }) => {
    await page.route('**/api/users', (route) =>
      route.fulfill({
        json: {
          users: [
            {
              id: 'u1',
              name: 'Solo Person',
              email: 'solo@example.com',
              role: 'agent',
              createdAt: new Date().toISOString(),
            },
          ],
        },
      }),
    )

    await page.goto('/users')

    await expect(page.getByText('1 user', { exact: true })).toBeVisible()
    await expect(page.getByRole('row').filter({ hasText: 'solo@example.com' })).toBeVisible()
  })
})
