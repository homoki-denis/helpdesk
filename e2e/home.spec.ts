import { accounts, expect, holdRequests, loadingStatus, test } from './fixtures'

test.describe('Home page', () => {
  test('shows a skeleton while checking the API, then "connected"', async ({
    agentPage: page,
  }) => {
    const release = await holdRequests(page, '**/api/health')

    await page.goto('/')
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()

    const checking = loadingStatus(page, 'Checking API…')
    await expect(checking).toBeVisible()
    await expect(checking.locator('[data-slot="skeleton"]')).toBeVisible()
    await expect(page.getByText('connected', { exact: true })).toHaveCount(0)

    release()

    await expect(page.getByText('connected', { exact: true })).toBeVisible()
    await expect(checking).toHaveCount(0)
  })

  test('shows "unreachable" when the health check fails', async ({ agentPage: page }) => {
    await page.route('**/api/health', (route) => route.fulfill({ status: 500, json: {} }))

    await page.goto('/')

    await expect(page.getByText('unreachable', { exact: true })).toBeVisible()
    await expect(loadingStatus(page, 'Checking API…')).toHaveCount(0)
  })
})

test.describe('App shell loading', () => {
  test('shows a skeleton app shell until the session loads, then the navbar', async ({
    agentPage: page,
  }) => {
    const release = await holdRequests(page, '**/api/auth/get-session')

    await page.goto('/')

    const shell = loadingStatus(page, 'Loading…')
    await expect(shell).toBeVisible()
    await expect(shell.locator('[data-slot="skeleton"]').first()).toBeVisible()
    await expect(page.getByRole('navigation')).toHaveCount(0)

    release()

    await expect(page.getByRole('navigation')).toBeVisible()
    await expect(page.getByRole('heading', { name: `Welcome, ${accounts.agent.name}` })).toBeVisible()
    await expect(shell).toHaveCount(0)
  })
})
