import type { Locator, Page, PlaywrightWorkerArgs } from '@playwright/test'
import {
  accounts,
  expect,
  holdRequests,
  loadingStatus,
  signInViaApi,
  submitLoginForm,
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

// ---------------------------------------------------------------------------
// Creating users
// ---------------------------------------------------------------------------

// The test DB is only reset once per run, so every created user needs a unique email.
let emailCounter = 0
function uniqueEmail(label: string) {
  emailCounter += 1
  const suffix = `${Date.now()}-${emailCounter}-${Math.random().toString(36).slice(2, 8)}`
  return `e2e-${label}-${suffix}@example.com`
}

const NEW_PASSWORD = 'new-user-pass-123'

function newUserBody(label: string, overrides: Record<string, unknown> = {}) {
  return { name: `E2E ${label}`, email: uniqueEmail(label), password: NEW_PASSWORD, ...overrides }
}

/** A fresh API context (own cookie jar) for signing in as a newly created user. */
async function newApiContext(playwright: PlaywrightWorkerArgs['playwright']) {
  return playwright.request.newContext({ baseURL: test.info().project.use.baseURL })
}

test.describe('POST /api/users', () => {
  test('returns 401 without a session', async ({ request }) => {
    const res = await request.post('/api/users', { data: newUserBody('anon') })

    expect(res.status()).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
  })

  test('returns 403 Forbidden for an agent and creates nothing', async ({ request }) => {
    await signInViaApi(request, 'agent')
    const body = newUserBody('by-agent')

    const res = await request.post('/api/users', { data: body })

    expect(res.status()).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
    // The user must not have been created: signing in with it fails.
    const signIn = await request.post('/api/auth/sign-in/email', {
      data: { email: body.email, password: body.password },
    })
    expect(signIn.ok()).toBe(false)
  })

  test('creates an agent and returns 201 with only public fields', async ({ request }) => {
    await signInViaApi(request, 'admin')
    const body = newUserBody('created')

    const res = await request.post('/api/users', { data: body })

    expect(res.status()).toBe(201)
    const json = await res.json()
    expect(Object.keys(json)).toEqual(['user'])
    expect(Object.keys(json.user).sort()).toEqual(USER_KEYS)
    expect(json.user).toMatchObject({ name: body.name, email: body.email, role: 'agent' })
    expect(typeof json.user.id).toBe('string')
    expect(Number.isNaN(Date.parse(json.user.createdAt))).toBe(false)
    const raw = JSON.stringify(json)
    expect(raw).not.toMatch(/password|hash|token|session|secret/i)
    expect(raw).not.toContain(NEW_PASSWORD)
  })

  test('lists the created user in GET /api/users', async ({ request }) => {
    await signInViaApi(request, 'admin')
    const created = await request.post('/api/users', { data: newUserBody('listed') })
    expect(created.status()).toBe(201)
    const { user } = (await created.json()) as { user: UserListItem }

    const { users } = (await (await request.get('/api/users')).json()) as { users: UserListItem[] }

    expect(users).toContainEqual(user)
  })

  test('trims the name and email and stores the email lower-cased', async ({ request }) => {
    await signInViaApi(request, 'admin')
    const email = uniqueEmail('mixed-case')

    const res = await request.post('/api/users', {
      data: { name: '  Padded Name  ', email: `  ${email.toUpperCase()}  `, password: NEW_PASSWORD },
    })

    expect(res.status()).toBe(201)
    expect((await res.json()).user).toMatchObject({ name: 'Padded Name', email })
  })

  test('ignores a role in the body: the new user is always an agent', async ({
    request,
    playwright,
  }) => {
    await signInViaApi(request, 'admin')
    const body = newUserBody('escalate', { role: 'admin' })

    const res = await request.post('/api/users', { data: body })

    expect(res.status()).toBe(201)
    expect((await res.json()).user.role).toBe('agent')

    // Signed in as the new user, the admin API is still forbidden.
    const newUser = await newApiContext(playwright)
    try {
      const signIn = await newUser.post('/api/auth/sign-in/email', {
        data: { email: body.email, password: body.password },
      })
      expect(signIn.ok()).toBe(true)
      expect((await signIn.json()).user.role).toBe('agent')
      expect((await newUser.get('/api/users')).status()).toBe(403)
    } finally {
      await newUser.dispose()
    }
  })

  test('the created user can sign in with the given password only', async ({
    request,
    playwright,
  }) => {
    await signInViaApi(request, 'admin')
    const body = newUserBody('can-sign-in')
    expect((await request.post('/api/users', { data: body })).status()).toBe(201)

    const newUser = await newApiContext(playwright)
    try {
      const wrong = await newUser.post('/api/auth/sign-in/email', {
        data: { email: body.email, password: 'definitely-wrong' },
      })
      expect(wrong.ok()).toBe(false)

      const signIn = await newUser.post('/api/auth/sign-in/email', {
        data: { email: body.email, password: body.password },
      })
      expect(signIn.status()).toBe(200)
      const session = await (await newUser.get('/api/auth/get-session')).json()
      expect(session.user).toMatchObject({ email: body.email, name: body.name, role: 'agent' })
    } finally {
      await newUser.dispose()
    }
  })

  test('returns 409 for an email that already exists', async ({ request }) => {
    await signInViaApi(request, 'admin')
    const body = newUserBody('dup')
    expect((await request.post('/api/users', { data: body })).status()).toBe(201)

    const res = await request.post('/api/users', { data: { ...body, name: 'Someone Else' } })

    expect(res.status()).toBe(409)
    expect(await res.json()).toEqual({ error: 'A user with this email already exists' })
  })

  test('returns 409 for a seeded email in upper case', async ({ request }) => {
    await signInViaApi(request, 'admin')

    const res = await request.post('/api/users', {
      data: { name: 'Impostor', email: accounts.admin.email.toUpperCase(), password: NEW_PASSWORD },
    })

    expect(res.status()).toBe(409)
    expect(await res.json()).toEqual({ error: 'A user with this email already exists' })
  })

  test('returns 400 with an error for every field on an empty body', async ({ request }) => {
    await signInViaApi(request, 'admin')

    const res = await request.post('/api/users', { data: {} })

    expect(res.status()).toBe(400)
    const json = await res.json()
    expect(json.error).toBe('Invalid input')
    expect(Object.keys(json.fields).sort()).toEqual(['email', 'name', 'password'])
  })

  const invalidCases: { title: string; field: 'name' | 'email' | 'password'; value: unknown }[] = [
    { title: 'a whitespace-only name', field: 'name', value: '   ' },
    { title: 'a name over 100 characters', field: 'name', value: 'n'.repeat(101) },
    { title: 'a non-string name', field: 'name', value: 123 },
    { title: 'an invalid email', field: 'email', value: 'not-an-email' },
    { title: 'a password under 8 characters', field: 'password', value: 'short12' },
    { title: 'a password over 128 characters', field: 'password', value: 'p'.repeat(129) },
  ]
  for (const { title, field, value } of invalidCases) {
    test(`returns 400 with a ${field} error for ${title}`, async ({ request }) => {
      await signInViaApi(request, 'admin')

      const res = await request.post('/api/users', {
        data: newUserBody('invalid', { [field]: value }),
      })

      expect(res.status()).toBe(400)
      const json = await res.json()
      expect(json.error).toBe('Invalid input')
      expect(Object.keys(json.fields)).toEqual([field])
      expect(Array.isArray(json.fields[field])).toBe(true)
      expect(json.fields[field].length).toBeGreaterThan(0)
    })
  }

  for (const [title, overrides] of [
    ['a 100-character name', { name: 'n'.repeat(100) }],
    ['an 8-character password', { password: 'p'.repeat(8) }],
    ['a 128-character password', { password: 'p'.repeat(128) }],
  ] as const) {
    test(`accepts ${title}`, async ({ request }) => {
      await signInViaApi(request, 'admin')

      const res = await request.post('/api/users', { data: newUserBody('boundary', overrides) })

      expect(res.status()).toBe(201)
    })
  }
})

test.describe('Users page: creating a user', () => {
  test.beforeEach(async ({ adminPage: page }) => {
    await page.goto('/users')
    await expect(page.getByRole('table')).toBeVisible()
  })

  function dialogOf(page: Page) {
    return page.getByRole('dialog', { name: 'New user' })
  }

  async function openDialog(page: Page) {
    await page.getByRole('button', { name: 'New user' }).click()
    const dialog = dialogOf(page)
    await expect(dialog).toBeVisible()
    return dialog
  }

  async function fillForm(
    dialog: Locator,
    values: { name: string; email: string; password: string },
  ) {
    await dialog.getByLabel('Name').fill(values.name)
    await dialog.getByLabel('Email').fill(values.email)
    await dialog.getByLabel('Password').fill(values.password)
  }

  /** Records POST /api/users requests so a test can assert none were sent. */
  function trackCreateRequests(page: Page) {
    const posts: string[] = []
    page.on('request', (req) => {
      if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/users') {
        posts.push(req.url())
      }
    })
    return posts
  }

  /** Makes POST /api/users fail with a 500; GETs still reach the server. */
  async function failCreateRequests(page: Page) {
    await page.route('**/api/users', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 500, json: { error: 'Failed to create user' } })
        : route.fallback(),
    )
  }

  test('opens a "New user" dialog with an empty, valid form', async ({ adminPage: page }) => {
    const dialog = await openDialog(page)

    for (const label of ['Name', 'Email', 'Password']) {
      await expect(dialog.getByLabel(label)).toHaveValue('')
      await expect(dialog.getByLabel(label)).toHaveAttribute('aria-invalid', 'false')
    }
    await expect(dialog.getByLabel('Password')).toHaveAttribute('type', 'password')
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Create user' })).toBeEnabled()
  })

  test('creates an agent: the dialog closes, the row appears and the count goes up', async ({
    adminPage: page,
  }) => {
    const countLabel = page.getByText(/^\d+ users?$/)
    const before = Number((await countLabel.textContent())!.split(' ')[0])
    const values = newUserBody('ui-created')
    const dialog = await openDialog(page)

    await fillForm(dialog, values)
    await dialog.getByRole('button', { name: 'Create user' }).click()

    await expect(dialog).toBeHidden()
    const row = page.getByRole('row').filter({ hasText: values.email })
    await expect(row).toHaveCount(1)
    await expect(row.getByRole('cell')).toHaveText([values.name, values.email, 'Agent', /\d/])
    await expect(countLabel).toHaveText(`${before + 1} users`)
  })

  test('a user created in the UI can then sign in as an agent', async ({ adminPage: page }) => {
    const values = newUserBody('ui-sign-in')
    const dialog = await openDialog(page)
    await fillForm(dialog, values)
    await dialog.getByRole('button', { name: 'Create user' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('row').filter({ hasText: values.email })).toHaveCount(1)

    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await submitLoginForm(page, values.email, values.password)

    await expect(page).toHaveURL(/\/$/)
    const nav = page.getByRole('navigation')
    await expect(nav.getByText(values.name, { exact: true })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Users' })).toHaveCount(0)
  })

  test('shows required errors for an empty form without sending a request', async ({
    adminPage: page,
  }) => {
    const posts = trackCreateRequests(page)
    const dialog = await openDialog(page)

    await dialog.getByRole('button', { name: 'Create user' }).click()

    await expect(dialog.getByText('Name is required')).toBeVisible()
    await expect(dialog.getByText('Email is required')).toBeVisible()
    await expect(dialog.getByText('Password must be at least 8 characters')).toBeVisible()
    for (const label of ['Name', 'Email', 'Password']) {
      await expect(dialog.getByLabel(label)).toHaveAttribute('aria-invalid', 'true')
    }
    await expect(dialog.getByLabel('Name')).toHaveAccessibleDescription('Name is required')
    await expect(dialog).toBeVisible()
    expect(posts).toEqual([])
  })

  test('flags an invalid email and a short password without sending a request', async ({
    adminPage: page,
  }) => {
    const posts = trackCreateRequests(page)
    const dialog = await openDialog(page)

    await fillForm(dialog, { name: 'Valid Name', email: 'not-an-email', password: 'short' })
    await dialog.getByRole('button', { name: 'Create user' }).click()

    await expect(dialog.getByText('Enter a valid email address')).toBeVisible()
    await expect(dialog.getByText('Password must be at least 8 characters')).toBeVisible()
    await expect(dialog.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true')
    await expect(dialog.getByLabel('Password')).toHaveAttribute('aria-invalid', 'true')
    await expect(dialog.getByLabel('Name')).toHaveAttribute('aria-invalid', 'false')
    await expect(dialog.getByText('Name is required')).toBeHidden()
    expect(posts).toEqual([])
  })

  test('treats a whitespace-only name as missing', async ({ adminPage: page }) => {
    const posts = trackCreateRequests(page)
    const dialog = await openDialog(page)

    await fillForm(dialog, { name: '   ', email: uniqueEmail('blank-name'), password: NEW_PASSWORD })
    await dialog.getByRole('button', { name: 'Create user' }).click()

    await expect(dialog.getByText('Name is required')).toBeVisible()
    await expect(dialog.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true')
    expect(posts).toEqual([])
  })

  test('shows the duplicate-email error under the email field and keeps the dialog open', async ({
    adminPage: page,
  }) => {
    const dialog = await openDialog(page)

    await fillForm(dialog, { name: 'Duplicate', email: accounts.agent.email, password: NEW_PASSWORD })
    await dialog.getByRole('button', { name: 'Create user' }).click()

    const email = dialog.getByLabel('Email')
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(email).toHaveAccessibleDescription('A user with this email already exists')
    await expect(dialog.getByRole('alert')).toHaveCount(0)
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('Name')).toHaveValue('Duplicate')
    await expect(dialog.getByRole('button', { name: 'Create user' })).toBeEnabled()
  })

  test('shows an alert when the server fails and keeps the dialog open', async ({
    adminPage: page,
  }) => {
    await failCreateRequests(page)
    const values = newUserBody('server-error')
    const dialog = await openDialog(page)

    await fillForm(dialog, values)
    await dialog.getByRole('button', { name: 'Create user' }).click()

    await expect(dialog.getByRole('alert')).toHaveText('Failed to create user. Please try again.')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('Email')).toHaveAttribute('aria-invalid', 'false')
    await expect(dialog.getByRole('button', { name: 'Create user' })).toBeEnabled()
    await expect(page.getByRole('row').filter({ hasText: values.email })).toHaveCount(0)
  })

  test('disables the submit button and shows "Creating…" while the request is pending', async ({
    adminPage: page,
  }) => {
    let release!: () => void
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/users', async (route) => {
      if (route.request().method() === 'POST') await released
      await route.fallback()
    })
    const values = newUserBody('pending')
    const dialog = await openDialog(page)

    await fillForm(dialog, values)
    await dialog.getByRole('button', { name: 'Create user' }).click()

    const pending = dialog.getByRole('button', { name: 'Creating…' })
    await expect(pending).toBeVisible()
    await expect(pending).toBeDisabled()

    release()

    await expect(dialog).toBeHidden()
    await expect(page.getByRole('row').filter({ hasText: values.email })).toHaveCount(1)
  })

  test('Cancel closes without creating a user and reopening shows an empty form', async ({
    adminPage: page,
  }) => {
    const posts = trackCreateRequests(page)
    const values = newUserBody('cancelled')
    let dialog = await openDialog(page)
    await fillForm(dialog, values)

    await dialog.getByRole('button', { name: 'Cancel' }).click()

    await expect(dialog).toBeHidden()
    expect(posts).toEqual([])
    await expect(page.getByRole('row').filter({ hasText: values.email })).toHaveCount(0)

    dialog = await openDialog(page)
    for (const label of ['Name', 'Email', 'Password']) {
      await expect(dialog.getByLabel(label)).toHaveValue('')
    }
  })

  test('reopening after Cancel clears validation errors', async ({ adminPage: page }) => {
    let dialog = await openDialog(page)
    await dialog.getByRole('button', { name: 'Create user' }).click()
    await expect(dialog.getByText('Name is required')).toBeVisible()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()

    dialog = await openDialog(page)

    await expect(dialog.getByText('Name is required')).toHaveCount(0)
    for (const label of ['Name', 'Email', 'Password']) {
      await expect(dialog.getByLabel(label)).toHaveAttribute('aria-invalid', 'false')
    }
  })

  test('reopening after Cancel clears the server-error alert', async ({ adminPage: page }) => {
    await failCreateRequests(page)
    let dialog = await openDialog(page)
    await fillForm(dialog, newUserBody('reset-alert'))
    await dialog.getByRole('button', { name: 'Create user' }).click()
    await expect(dialog.getByRole('alert')).toBeVisible()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()

    dialog = await openDialog(page)

    await expect(dialog.getByRole('alert')).toHaveCount(0)
    await expect(dialog.getByLabel('Name')).toHaveValue('')
  })
})
