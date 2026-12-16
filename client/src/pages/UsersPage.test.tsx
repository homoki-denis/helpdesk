import { screen, within } from '@testing-library/react'
import type { AxiosResponse } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import { renderWithQueryClient } from '@/test/render'
import UsersPage from './UsersPage'

vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }))

const getMock = vi.mocked(api.get)

const admin = {
  id: 'u1',
  name: 'Ada Admin',
  email: 'ada@example.com',
  role: 'admin' as const,
  createdAt: '2026-01-15T10:00:00.000Z',
}
const agent = {
  id: 'u2',
  name: 'Alan Agent',
  email: 'alan@example.com',
  role: 'agent' as const,
  createdAt: '2026-03-02T08:30:00.000Z',
}

function respondWith(users: unknown[]) {
  getMock.mockResolvedValue({ data: { users } } as AxiosResponse)
}

function renderPage() {
  return renderWithQueryClient(<UsersPage />)
}

beforeEach(() => {
  getMock.mockReset()
})

describe('UsersPage', () => {
  it('requests the user list from /users with an abort signal', async () => {
    respondWith([admin])
    renderPage()

    await screen.findByRole('table')
    expect(getMock).toHaveBeenCalledTimes(1)
    expect(getMock).toHaveBeenCalledWith('/users', { signal: expect.any(AbortSignal) })
  })

  it('shows a skeleton, not the table, while loading', () => {
    getMock.mockReturnValue(new Promise(() => {})) // never settles
    renderPage()

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading users…')
    expect(status.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Users' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByText(/\d+ users?$/)).not.toBeInTheDocument()
  })

  it('renders a row per user with name, email, role badge and created date', async () => {
    respondWith([admin, agent])
    renderPage()

    const table = await screen.findByRole('table')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    const headers = within(table).getAllByRole('columnheader').map((th) => th.textContent)
    expect(headers).toEqual(['Name', 'Email', 'Role', 'Created'])

    const [, ...rows] = within(table).getAllByRole('row') // first row is the header
    expect(rows).toHaveLength(2)

    const cells = (row: HTMLElement) => within(row).getAllByRole('cell').map((td) => td.textContent)
    expect(cells(rows[0])).toEqual([
      'Ada Admin',
      'ada@example.com',
      'Admin',
      new Date(admin.createdAt).toLocaleDateString(),
    ])
    expect(cells(rows[1])).toEqual([
      'Alan Agent',
      'alan@example.com',
      'Agent',
      new Date(agent.createdAt).toLocaleDateString(),
    ])
  })

  it('keeps the order the API returns', async () => {
    respondWith([agent, admin])
    renderPage()

    const table = await screen.findByRole('table')
    const names = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[0].textContent)
    expect(names).toEqual(['Alan Agent', 'Ada Admin'])
  })

  it('shows the user count next to the heading', async () => {
    respondWith([admin, agent])
    renderPage()

    expect(await screen.findByText('2 users')).toBeInTheDocument()
  })

  it('uses the singular for a single user', async () => {
    respondWith([admin])
    renderPage()

    expect(await screen.findByText('1 user')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(2) // header + one user
  })

  it('shows an empty state instead of a table when there are no users', async () => {
    respondWith([])
    renderPage()

    expect(await screen.findByText('No users found.')).toBeInTheDocument()
    expect(screen.getByText('0 users')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows an error alert when the request fails', async () => {
    getMock.mockRejectedValue(new Error('Request failed with status code 500'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to load users. Please try again.',
    )
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByText(/\d+ users?$/)).not.toBeInTheDocument()
  })

  it('shows the "New user" button in every state, even while loading', () => {
    getMock.mockReturnValue(new Promise(() => {}))
    renderPage()

    expect(screen.getByRole('button', { name: 'New user' })).toBeInTheDocument()
  })

  it('renders user-supplied text as text, not HTML', async () => {
    respondWith([{ ...agent, name: '<img src=x onerror=alert(1)>' }])
    renderPage()

    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
  })
})
