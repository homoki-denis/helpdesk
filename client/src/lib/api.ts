import axios from 'axios'

// Shared HTTP client for our own API. Same-origin (Vite proxies /api to the server),
// so the session cookie is sent automatically. Non-2xx responses reject.
export const api = axios.create({ baseURL: '/api' })
