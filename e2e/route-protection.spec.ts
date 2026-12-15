import { accounts, expect, test } from './fixtures'

test.describe('Signed-out route protection', () => {
  for (const path of ['/', '/users', '/does-not-exist', '/users/123/edit']) {
    test(`signed-out visit to ${path} redirects to /login`, async ({ page }) => {
      await page.goto(path)

      await expect(page).toHaveURL(/\/login$/)
      await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
      await expect(page.getByRole('navigation')).toBeHidden()
    })
  }
})

test.describe('Signed-in routing', () => {
  test('unknown routes redirect a signed-in user to /', async ({ agentPage: page }) => {
    await page.goto('/does-not-exist')

    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()
  })
})

test.describe('Role-based access', () => {
  test('admin sees the Users nav link and can open /users through it', async ({
    adminPage: page,
  }) => {
    await page.goto('/')
    const usersLink = page.getByRole('navigation').getByRole('link', { name: 'Users' })
    await expect(usersLink).toBeVisible()

    await usersLink.click()

    await expect(page).toHaveURL(/\/users$/)
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible()
  })

  test('admin can open /users directly', async ({ adminPage: page }) => {
    await page.goto('/users')

    await expect(page).toHaveURL(/\/users$/)
    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible()
  })

  test('agent does not see the Users nav link', async ({ agentPage: page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()

    await expect(page.getByRole('navigation').getByRole('link', { name: 'Users' })).toHaveCount(0)
  })

  test('agent visiting /users is redirected to /', async ({ agentPage: page }) => {
    await page.goto('/users')

    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeHidden()
  })
})
