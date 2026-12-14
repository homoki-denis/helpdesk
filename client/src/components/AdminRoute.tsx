import { Navigate, Outlet } from 'react-router'
import { authClient } from '@/lib/auth-client'

// Nest inside ProtectedRoute: the session is already loaded and non-null there.
export default function AdminRoute() {
  const { data: session } = authClient.useSession()

  if (session?.user.role !== 'admin') {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
