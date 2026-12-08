import { useEffect, useState } from 'react'
import { authClient } from '@/lib/auth-client'

export default function HomePage() {
  const { data: session } = authClient.useSession()
  const [status, setStatus] = useState<'checking' | 'ok' | 'error'>('checking')

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => setStatus(data.status === 'ok' ? 'ok' : 'error'))
      .catch(() => setStatus('error'))
  }, [])

  return (
    <div>
      <h1 className="mb-2 text-xl font-bold">Welcome, {session?.user.name}</h1>
      <p>
        API:{' '}
        {status === 'checking' && <span className="text-gray-500">checking...</span>}
        {status === 'ok' && <span className="font-medium text-green-600">connected</span>}
        {status === 'error' && <span className="font-medium text-red-600">unreachable</span>}
      </p>
    </div>
  )
}
