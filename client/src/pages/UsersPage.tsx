import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

interface UserListItem {
  id: string
  name: string
  email: string
  role: 'admin' | 'agent'
  createdAt: string
}

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; users: UserListItem[] }

export default function UsersPage() {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    fetch('/api/users')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<{ users: UserListItem[] }>
      })
      .then(({ users }) => !cancelled && setState({ status: 'ok', users }))
      .catch(() => !cancelled && setState({ status: 'error' }))
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div>
      <div className="mb-4 flex items-baseline gap-3">
        <h1 className="text-xl font-bold">Users</h1>
        {state.status === 'ok' && (
          <span className="text-sm text-gray-500">
            {state.users.length} {state.users.length === 1 ? 'user' : 'users'}
          </span>
        )}
      </div>

      {state.status === 'loading' && <p className="text-gray-500">Loading users…</p>}

      {state.status === 'error' && (
        <p role="alert" className="text-sm text-red-600">
          Failed to load users. Please try again.
        </p>
      )}

      {state.status === 'ok' && state.users.length === 0 && (
        <p className="text-gray-500">No users found.</p>
      )}

      {state.status === 'ok' && state.users.length > 0 && (
        <div className="rounded-md border border-gray-200 bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">{user.name}</TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>
                    <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                      {user.role === 'admin' ? 'Admin' : 'Agent'}
                    </Badge>
                  </TableCell>
                  <TableCell>{new Date(user.createdAt).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
