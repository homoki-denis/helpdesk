# Helpdesk

AI-assisted helpdesk. See `project-scope.md`, `tech-stack.md` and `implementation-plan.md` for scope and roadmap.

## Layout

Bun workspaces monorepo:

- `client/` — React 19 + Vite + React Router 7, Tailwind CSS v4, shadcn/ui (base-nova style, Base UI primitives). Path alias `@/*` → `src/*`.
- `server/` — Express + TypeScript on Bun, Prisma 7 (PostgreSQL, client generated to `src/generated/prisma`), Better Auth.

## Commands

- `bun run dev` — run client and server together (also `dev:client`, `dev:server`)
- `bun run --cwd server seed` — seed the admin and (optionally) a dev agent from `server/.env`
- Typecheck: `bunx tsc --noEmit -p client` / `bunx tsc --noEmit -p server` / `bunx tsc --noEmit -p e2e`
- Prisma CLI: the config file is `server/prisma7.config.ts`, so pass `--config prisma7.config.ts`
- `bun run test` — client component tests (Vitest); `bun run --cwd client test:watch` for watch mode
- `bun run test:e2e` (or `test:e2e:ui`) — Playwright e2e tests; `bun run test:db:reset` — migrate, wipe and seed the test DB by hand

## Auth

- Better Auth with email/password; **public sign-up is disabled** (`disableSignUp` + `/sign-up/email` removed). Accounts are created by the seed script or by admins on the Users page.
- `user.role` is a Prisma enum `Role` (`admin` | `agent`), declared as a Better Auth additional field with `input: false`.
- The client mirrors that field with `inferAdditionalFields` in `client/src/lib/auth-client.ts` so `session.user.role` is typed — keep it in sync with `server/src/lib/auth.ts`.
- Vite proxies `/api` to the server, so the auth client uses the default same-origin base path.
- Server: `requireAuth` middleware puts the user in `res.locals.user`. **Every admin endpoint must use `requireAdmin`** (`server/src/middleware/requireAdmin.ts`); client guards are UI only.
- Rate limiting is enabled **only in production** (`NODE_ENV=production`, in-memory), so dev and e2e runs can sign in repeatedly. Better Auth reads the client IP from `x-helpdesk-client-ip`, which `index.ts` always overwrites with `req.ip`, so clients can't spoof it. Set `TRUST_PROXY` when deployed behind a proxy.
- `bun run start` sets `NODE_ENV=production`; in production the server refuses a non-https `BETTER_AUTH_URL` and the seed refuses to create the dev agent.

## Data fetching (client)

- **Always use TanStack Query + axios for data fetching.** Never call `fetch`, and never load data in `useEffect` + `useState`.
- HTTP goes through the shared axios instance `api` (`client/src/lib/api.ts`, `baseURL: '/api'`, so paths are like `api.get('/users')`). Non-2xx responses reject.
- Reads use `useQuery`; writes use `useMutation` and invalidate the affected query keys on success. Pass the query's `signal` to axios: `queryFn: async ({ signal }) => (await api.get<T>('/users', { signal })).data`.
- Render from `isPending` / `isError` / `data`. Query keys are arrays starting with the resource name (`['users']`, `['users', id]`).
- The single `QueryClient` lives in `client/src/lib/query-client.ts` (provided in `main.tsx`): no retries on 4xx, one retry otherwise. The Navbar calls `queryClient.clear()` on sign-out; keep that so cached data never leaks to the next user.
- Exception: auth (sign-in, sign-out, session) goes through Better Auth's `authClient`, not axios.

## Client routing

- `ProtectedRoute` — requires a session, renders `Navbar` + `<Outlet />`.
- `AdminRoute` — nested inside `ProtectedRoute`; redirects non-admins to `/`.
- Admin-only pages go under `AdminRoute` in `App.tsx`; admin-only nav links are gated by Navbar's `isAdmin` prop.
- `/users` — admin user list (table of name, email, role, created), backed by `GET /api/users` (`server/src/routes/users.ts`, `requireAdmin`, explicit `publicUserSelect` so no sensitive fields leak).
- "New user" dialog (`client/src/pages/CreateUserDialog.tsx`) → `POST /api/users` (`requireAdmin`, zod-validated; 400/409/201). New users are always `agent`; the role is never read from the body. The client and server zod schemas are duplicated, so keep them in sync.
- Accounts (seed and API) are created with `createUserWithPassword` in `server/src/lib/users.ts`. It hashes with Better Auth's hasher and writes the user and credential account in one nested Prisma create.

## Component testing

- Vitest + React Testing Library + jest-dom, configured in the `test` block of `client/vite.config.ts` (jsdom). Tests sit next to the component as `*.test.tsx` under `client/src`.
- Render components that use queries with `renderWithQueryClient` (`client/src/test/render.tsx`: fresh `QueryClient` per test, retries off). Mock the API with `vi.mock('@/lib/api', ...)` and `vi.mocked(api.get)`; don't hit the network.
- Query by role/label/text like a user would; check loading (skeleton `role="status"`), error (`role="alert"`), empty and success states.

## E2E testing

- **Use the `e2e-test-writer` subagent (`.claude/agents/e2e-test-writer.md`) to write, extend, fix or debug E2E tests.** It holds the Playwright setup details and test conventions; don't write tests in `e2e/` directly.
- Run output goes to `e2e/test-results/` and `e2e/playwright-report/` (gitignored), not the repo root.
- Tests run against a separate database (`helpdesk_test`, configured in `server/.env.test`) and separate ports (3001/5174), never the dev database.
- When changing the test setup (`playwright.config.ts`, `e2e/global-setup.ts`, `server/.env.test`, `server/src/scripts/reset-test-db.ts`), update the subagent's instructions to match.

## Dev accounts

Seeded from `server/.env` (`SEED_ADMIN_*`, `SEED_AGENT_*`):

- Admin: `SEED_ADMIN_EMAIL` in `server/.env`
- Agent: `agent@example.com` / `password123`
