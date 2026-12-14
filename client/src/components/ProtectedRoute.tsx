import { Navigate, Outlet } from 'react-router'
import { authClient } from '@/lib/auth-client'
import Navbar from './Navbar'

export default function ProtectedRoute() {
  const { data: session, isPending } = authClient.useSession()

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center text-gray-500">Loading…</div>
    )
  }

  if (!session) {
    return <Navigate to="/login" replace />
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar name={session.user.name} isAdmin={session.user.role === 'admin'} />
      <main className="mx-auto max-w-6xl p-6">
        <Outlet />
      </main>
    </div>
  )
}
