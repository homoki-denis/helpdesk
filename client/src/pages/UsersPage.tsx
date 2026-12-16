import { useQuery } from '@tanstack/react-query'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { api } from '@/lib/api'
import CreateUserDialog from './CreateUserDialog'

interface UserListItem {
  id: string
  name: string
  email: string
  role: 'admin' | 'agent'
  createdAt: string
}

export default function UsersPage() {
  const { data: users, isPending, isError } = useQuery({
    queryKey: ['users'],
    queryFn: async ({ signal }) =>
      (await api.get<{ users: UserListItem[] }>('/users', { signal })).data.users,
  })

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-bold">Users</h1>
          {users && (
            <span className="text-sm text-gray-500">
              {users.length} {users.length === 1 ? 'user' : 'users'}
            </span>
          )}
        </div>
        <CreateUserDialog />
      </div>

      {isPending && <UsersTableSkeleton />}

      {isError && (
        <p role="alert" className="text-sm text-red-600">
          Failed to load users. Please try again.
        </p>
      )}

      {users && users.length === 0 && (
        <p className="text-gray-500">No users found.</p>
      )}

      {users && users.length > 0 && (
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
              {users.map((user) => (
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

// Same shape as the users table (header + rows), without being a real <table>.
function UsersTableSkeleton() {
  return (
    <div role="status" className="rounded-md border border-gray-200 bg-white">
      <span className="sr-only">Loading users…</span>
      <div className="flex gap-4 border-b border-gray-200 px-2 py-3">
        {['w-24', 'w-40', 'w-16', 'w-20'].map((width) => (
          <Skeleton key={width} className={`h-4 ${width}`} />
        ))}
      </div>
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-center gap-4 border-b border-gray-100 px-2 py-3 last:border-0">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-5 w-16 rounded-4xl" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  )
}
