import { useQuery } from '@tanstack/react-query'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { authClient } from '@/lib/auth-client'

export default function HomePage() {
  const { data: session } = authClient.useSession()
  const health = useQuery({
    queryKey: ['health'],
    queryFn: async ({ signal }) => (await api.get<{ status: string }>('/health', { signal })).data,
  })
  const status = health.isPending ? 'checking' : health.data?.status === 'ok' ? 'ok' : 'error'

  return (
    <div>
      <h1 className="mb-2 text-xl font-bold">Welcome, {session?.user.name}</h1>
      <p>
        API:{' '}
        {status === 'checking' && (
          <span role="status" className="inline-block align-middle">
            <span className="sr-only">Checking API…</span>
            <Skeleton className="h-4 w-20" />
          </span>
        )}
        {status === 'ok' && <span className="font-medium text-green-600">connected</span>}
        {status === 'error' && <span className="font-medium text-red-600">unreachable</span>}
      </p>
    </div>
  )
}
