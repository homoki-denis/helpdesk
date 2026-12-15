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
- `bun run test:e2e` (or `test:e2e:ui`) — Playwright e2e tests; `bun run test:db:reset` — migrate, wipe and seed the test DB by hand

## Auth

- Better Auth with email/password; **public sign-up is disabled** (`disableSignUp` + `/sign-up/email` removed). Accounts are created by the seed script or, later, by admins.
- `user.role` is a Prisma enum `Role` (`admin` | `agent`), declared as a Better Auth additional field with `input: false`.
- The client mirrors that field with `inferAdditionalFields` in `client/src/lib/auth-client.ts` so `session.user.role` is typed — keep it in sync with `server/src/lib/auth.ts`.
- Vite proxies `/api` to the server, so the auth client uses the default same-origin base path.
- Server: `requireAuth` middleware puts the user in `res.locals.user`. **Every admin endpoint must use `requireAdmin`** (`server/src/middleware/requireAdmin.ts`); client guards are UI only.
- Rate limiting is enabled **only in production** (`NODE_ENV=production`, in-memory), so dev and e2e runs can sign in repeatedly. Better Auth reads the client IP from `x-helpdesk-client-ip`, which `index.ts` always overwrites with `req.ip`, so clients can't spoof it. Set `TRUST_PROXY` when deployed behind a proxy.
- `bun run start` sets `NODE_ENV=production`; in production the server refuses a non-https `BETTER_AUTH_URL` and the seed refuses to create the dev agent.

## Client routing

- `ProtectedRoute` — requires a session, renders `Navbar` + `<Outlet />`.
- `AdminRoute` — nested inside `ProtectedRoute`; redirects non-admins to `/`.
- Admin-only pages go under `AdminRoute` in `App.tsx`; admin-only nav links are gated by Navbar's `isAdmin` prop.
- `/users` — admin user management page (currently a heading only).

## E2E testing (Playwright)

- `playwright.config.ts` at the root, tests in `e2e/` (Chromium only, `workers: 1` because tests share one DB).
- All test settings live in `server/.env.test` (gitignored; template in `.env.test.example`): `NODE_ENV=test`, a **separate database** (`helpdesk_test`), server on 3001, client on 5174 — so it runs alongside `bun run dev`. The config loads that file, so tests read seeded credentials from `process.env.SEED_*`.
- Playwright starts the server (`server` script `start:test`, `bun --env-file=.env.test`) and Vite (with `API_URL` pointing its `/api` proxy at 3001), then `e2e/global-setup.ts` runs `test:db:reset`.
- `test:db:reset` (`server/src/scripts/reset-test-db.ts`) runs `prisma migrate deploy` (creates the DB if missing), truncates every table except `_prisma_migrations`, then runs the seed. It refuses unless `NODE_ENV=test` and the DB name ends in `_test`.
- Test accounts: `admin@example.com` / `agent@example.com`, both `password123`.
- Prisma's config file is `server/prisma7.config.ts`, so Prisma CLI calls need `--config prisma7.config.ts`.

## Dev accounts

Seeded from `server/.env` (`SEED_ADMIN_*`, `SEED_AGENT_*`):

- Admin: `SEED_ADMIN_EMAIL` in `server/.env`
- Agent: `agent@example.com` / `password123`
