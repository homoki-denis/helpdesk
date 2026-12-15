import { accounts, expect, submitLoginForm, test } from './fixtures'

test.describe('Login form validation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login')
  })

  test('shows required errors for both empty fields and marks them invalid', async ({ page }) => {
    const email = page.getByLabel('Email')
    const password = page.getByLabel('Password')
    await expect(email).toHaveAttribute('aria-invalid', 'false')
    await expect(password).toHaveAttribute('aria-invalid', 'false')

    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page.getByText('Email is required')).toBeVisible()
    await expect(page.getByText('Password is required')).toBeVisible()
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(password).toHaveAttribute('aria-invalid', 'true')
    // Errors are wired to their inputs for assistive tech.
    await expect(email).toHaveAccessibleDescription('Email is required')
    await expect(password).toHaveAccessibleDescription('Password is required')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('treats a whitespace-only email as empty', async ({ page }) => {
    await submitLoginForm(page, '   ', 'whatever')
    await expect(page.getByText('Email is required')).toBeVisible()
    await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true')
  })

  test('rejects an invalid email format without calling the API', async ({ page }) => {
    let signInCalled = false
    page.on('request', (req) => {
      if (req.url().includes('/api/auth/sign-in')) signInCalled = true
    })

    await submitLoginForm(page, 'not-an-email', 'password123')

    await expect(page.getByText('Enter a valid email address')).toBeVisible()
    await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByLabel('Password')).toHaveAttribute('aria-invalid', 'false')
    await expect(page.getByText('Password is required')).toBeHidden()
    expect(signInCalled).toBe(false)
  })

  test('only flags the missing password when the email is valid', async ({ page }) => {
    await page.getByLabel('Email').fill(accounts.agent.email)
    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page.getByText('Password is required')).toBeVisible()
    await expect(page.getByLabel('Password')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'false')
  })

  test('clears a field error once the field is corrected', async ({ page }) => {
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByText('Email is required')).toBeVisible()

    await page.getByLabel('Email').fill(accounts.agent.email)

    await expect(page.getByText('Email is required')).toBeHidden()
    await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'false')
    // The untouched password field keeps its error.
    await expect(page.getByText('Password is required')).toBeVisible()
  })

  test('disables the submit button and shows a pending label while signing in', async ({
    page,
  }) => {
    let release!: () => void
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/auth/sign-in/email', async (route) => {
      await released
      await route.continue()
    })

    await submitLoginForm(page, accounts.agent.email, accounts.agent.password)

    const pending = page.getByRole('button', { name: 'Signing in…' })
    await expect(pending).toBeVisible()
    await expect(pending).toBeDisabled()

    release()
    await expect(page).toHaveURL(/\/$/)
  })
})

test.describe('Failed sign-in', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login')
  })

  test('wrong password shows an error, stays on /login and creates no session', async ({
    page,
  }) => {
    await submitLoginForm(page, accounts.agent.email, 'wrong-password')

    await expect(page.getByRole('alert')).toHaveText('Invalid email or password')
    await expect(page).toHaveURL(/\/login$/)
    // The button is usable again for another attempt.
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled()
    expect((await page.request.get('/api/me')).status()).toBe(401)
  })

  test('unknown email shows the same generic error as a wrong password', async ({ page }) => {
    await submitLoginForm(page, `nobody-${Date.now()}@example.com`, 'password123')

    await expect(page.getByRole('alert')).toHaveText('Invalid email or password')
    await expect(page).toHaveURL(/\/login$/)
    expect((await page.request.get('/api/me')).status()).toBe(401)
  })

  test('password is case-sensitive', async ({ page }) => {
    await submitLoginForm(page, accounts.agent.email, accounts.agent.password.toUpperCase())

    await expect(page.getByRole('alert')).toHaveText('Invalid email or password')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('a failed attempt followed by correct credentials signs in', async ({ page }) => {
    await submitLoginForm(page, accounts.agent.email, 'wrong-password')
    await expect(page.getByRole('alert')).toBeVisible()

    await page.getByLabel('Password').fill(accounts.agent.password)
    await page.getByRole('button', { name: 'Sign in' }).click()

    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()
  })
})

test.describe('Successful sign-in', () => {
  for (const role of ['admin', 'agent'] as const) {
    test(`${role} is redirected to / and sees their name`, async ({ page }) => {
      const { email, password, name } = accounts[role]
      await page.goto('/login')
      await submitLoginForm(page, email, password)

      await expect(page).toHaveURL(/\/$/)
      await expect(page.getByRole('heading', { name: `Welcome, ${name}` })).toBeVisible()
      await expect(page.getByRole('navigation').getByText(name, { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
    })
  }

  test('surrounding whitespace in the email is trimmed', async ({ page }) => {
    await page.goto('/login')
    await submitLoginForm(page, `  ${accounts.agent.email}  `, accounts.agent.password)

    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()
  })

  test('email is matched case-insensitively', async ({ page }) => {
    await page.goto('/login')
    await submitLoginForm(page, accounts.agent.email.toUpperCase(), accounts.agent.password)

    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()
  })
})

test.describe('Already signed in', () => {
  test('visiting /login redirects to /', async ({ agentPage: page }) => {
    await page.goto('/login')

    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeHidden()
  })
})
