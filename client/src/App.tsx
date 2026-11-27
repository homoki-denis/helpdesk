import { useEffect, useState } from 'react'
import { Routes, Route } from 'react-router'

function Home() {
  const [status, setStatus] = useState<'checking' | 'ok' | 'error'>('checking')

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => setStatus(data.status === 'ok' ? 'ok' : 'error'))
      .catch(() => setStatus('error'))
  }, [])

  return (
    <div className="p-4">
      <h1 className="text-xl font-bold mb-2">Helpdesk</h1>
      <p>
        API:{' '}
        {status === 'checking' && <span className="text-gray-500">checking...</span>}
        {status === 'ok' && <span className="text-green-600 font-medium">connected</span>}
        {status === 'error' && <span className="text-red-600 font-medium">unreachable</span>}
      </p>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
    </Routes>
  )
}
