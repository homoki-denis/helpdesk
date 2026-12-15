import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test'

export type Role = 'admin' | 'agent'

export interface Account {
  email: string
  password: string
  name: string
}

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} must be set (see server/.env.test)`)
  return value
}

// Seeded by `test:db:reset` from server/.env.test.
export const accounts: Record<Role, Account> = {
  admin: {
    email: requireEnv('SEED_ADMIN_EMAIL'),
    password: requireEnv('SEED_ADMIN_PASSWORD'),
    name: process.env.SEED_ADMIN_NAME ?? 'Admin',
  },
  agent: {
    email: requireEnv('SEED_AGENT_EMAIL'),
    password: requireEnv('SEED_AGENT_PASSWORD'),
    name: process.env.SEED_AGENT_NAME ?? 'Agent',
  },
}

export const SESSION_COOKIE = 'better-auth.session_token'

/** Signs in through the API; the session cookie lands on whatever context `request` belongs to. */
export async function signInViaApi(request: APIRequestContext, role: Role) {
  const { email, password } = accounts[role]
  const res = await request.post('/api/auth/sign-in/email', { data: { email, password } })
  expect(res.ok(), `sign-in as ${role} failed with ${res.status()}`).toBe(true)
  return res
}

/** Fills and submits the login form (does not wait for the outcome). */
export async function submitLoginForm(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

/**
 * Holds every request matching `url` until the returned function is called,
 * so a test can assert a loading state deterministically.
 */
export async function holdRequests(page: Page, url: string): Promise<() => void> {
  let release!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route(url, async (route) => {
    await released
    await route.continue()
  })
  return release
}

/**
 * A loading region: `role="status"` with an sr-only label. `status` takes its
 * accessible name from the author only (not its content), so match the label as text.
 */
export function loadingStatus(page: Page, label: string) {
  return page.getByRole('status').filter({ hasText: label })
}

type Fixtures = {
  /** A page whose context is signed in as the seeded admin. */
  adminPage: Page
  /** A page whose context is signed in as the seeded agent. */
  agentPage: Page
}

export const test = base.extend<Fixtures>({
  adminPage: async ({ page }, use) => {
    await signInViaApi(page.request, 'admin')
    await use(page)
  },
  agentPage: async ({ page }, use) => {
    await signInViaApi(page.request, 'agent')
    await use(page)
  },
})

export { expect }
