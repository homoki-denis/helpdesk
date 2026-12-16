import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { AxiosError, type AxiosResponse } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import { renderWithQueryClient } from '@/test/render'
import UsersPage from './UsersPage'

vi.mock('@/lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

const getMock = vi.mocked(api.get)
const postMock = vi.mocked(api.post)

const newUser = {
  id: 'u9',
  name: 'Nina New',
  email: 'nina@example.com',
  role: 'agent' as const,
  createdAt: '2026-12-16T09:00:00.000Z',
}

function axiosErrorWithStatus(status: number) {
  return new AxiosError('Request failed', String(status), undefined, undefined, {
    status,
    data: {},
  } as AxiosResponse)
}

async function openDialog() {
  renderWithQueryClient(<UsersPage />)
  await screen.findByText('0 users')
  fireEvent.click(screen.getByRole('button', { name: 'New user' }))
  return screen.findByRole('dialog')
}

function fill(dialog: HTMLElement, values: { name?: string; email?: string; password?: string }) {
  for (const [label, value] of [
    ['Name', values.name],
    ['Email', values.email],
    ['Password', values.password],
  ] as const) {
    if (value !== undefined) {
      fireEvent.change(within(dialog).getByLabelText(label), { target: { value } })
    }
  }
}

function submit(dialog: HTMLElement) {
  fireEvent.click(within(dialog).getByRole('button', { name: 'Create user' }))
}

beforeEach(() => {
  getMock.mockReset()
  postMock.mockReset()
  getMock.mockResolvedValue({ data: { users: [] } } as AxiosResponse)
})

describe('CreateUserDialog', () => {
  it('opens a dialog with name, email and password fields', async () => {
    const dialog = await openDialog()

    expect(within(dialog).getByRole('heading', { name: 'New user' })).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Name')).toHaveAttribute('type', 'text')
    expect(within(dialog).getByLabelText('Email')).toHaveAttribute('type', 'email')
    expect(within(dialog).getByLabelText('Password')).toHaveAttribute('type', 'password')
  })

  it('shows required errors and does not submit an empty form', async () => {
    const dialog = await openDialog()

    submit(dialog)

    expect(await within(dialog).findByText('Name is required')).toBeInTheDocument()
    expect(within(dialog).getByText('Email is required')).toBeInTheDocument()
    expect(within(dialog).getByText('Password must be at least 8 characters')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true')
    expect(postMock).not.toHaveBeenCalled()
  })

  it('rejects an invalid email and a short password', async () => {
    const dialog = await openDialog()

    fill(dialog, { name: 'Nina', email: 'not-an-email', password: 'short' })
    submit(dialog)

    expect(await within(dialog).findByText('Enter a valid email address')).toBeInTheDocument()
    expect(within(dialog).getByText('Password must be at least 8 characters')).toBeInTheDocument()
    expect(postMock).not.toHaveBeenCalled()
  })

  it('creates the user, closes the dialog and refetches the list', async () => {
    postMock.mockResolvedValue({ data: { user: newUser } } as AxiosResponse)
    const dialog = await openDialog()
    getMock.mockResolvedValue({ data: { users: [newUser] } } as AxiosResponse)

    fill(dialog, { name: '  Nina New ', email: 'nina@example.com', password: 'password123' })
    submit(dialog)

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(postMock).toHaveBeenCalledWith('/users', {
      name: 'Nina New',
      email: 'nina@example.com',
      password: 'password123',
    })
    expect(getMock).toHaveBeenCalledTimes(2)
    expect(await screen.findByRole('cell', { name: 'Nina New' })).toBeInTheDocument()
  })

  it('shows an email error when the email is already taken', async () => {
    postMock.mockRejectedValue(axiosErrorWithStatus(409))
    const dialog = await openDialog()

    fill(dialog, { name: 'Nina', email: 'taken@example.com', password: 'password123' })
    submit(dialog)

    expect(
      await within(dialog).findByText('A user with this email already exists'),
    ).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('shows an alert when the request fails for another reason', async () => {
    postMock.mockRejectedValue(axiosErrorWithStatus(500))
    const dialog = await openDialog()

    fill(dialog, { name: 'Nina', email: 'nina@example.com', password: 'password123' })
    submit(dialog)

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Failed to create user. Please try again.',
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('clears the form when the dialog is cancelled and reopened', async () => {
    const dialog = await openDialog()
    fill(dialog, { name: 'Draft' })
    submit(dialog)
    await within(dialog).findByText('Email is required')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'New user' }))
    const reopened = await screen.findByRole('dialog')

    expect(within(reopened).getByLabelText('Name')).toHaveValue('')
    expect(within(reopened).queryByText('Email is required')).not.toBeInTheDocument()
  })
})
