# Helpdesk

AI-assisted helpdesk. See `project-scope.md`, `tech-stack.md` and `implementation-plan.md` for scope and roadmap.

## Layout

Bun workspaces monorepo:

- `client/` — React 19 + Vite + React Router 7, Tailwind CSS v4, shadcn/ui (base-nova style, Base UI primitives). Path alias `@/*` → `src/*`.
- `server/` — Express + TypeScript on Bun, Prisma 7 (PostgreSQL, client generated to `src/generated/prisma`), Better Auth.

## Commands

- `bun run dev` — run client and server together (also `dev:client`, `dev:server`)
- `bun run --cwd server seed` — seed the admin and (optionally) a dev agent from `server/.env`
- Typecheck: `bunx tsc --noEmit -p client` / `bunx tsc --noEmit -p server`

## Auth

- Better Auth with email/password; **public sign-up is disabled** (`disableSignUp` + `/sign-up/email` removed). Accounts are created by the seed script or, later, by admins.
- `user.role` is a Prisma enum `Role` (`admin` | `agent`), declared as a Better Auth additional field with `input: false`.
- The client mirrors that field with `inferAdditionalFields` in `client/src/lib/auth-client.ts` so `session.user.role` is typed — keep it in sync with `server/src/lib/auth.ts`.
- Vite proxies `/api` to the server, so the auth client uses the default same-origin base path.
- Server: `requireAuth` middleware puts the user in `res.locals.user`. **Every admin endpoint must use `requireAdmin`** (`server/src/middleware/requireAdmin.ts`); client guards are UI only.
- Rate limiting is explicitly enabled (in-memory, all environments). Better Auth reads the client IP from `x-helpdesk-client-ip`, which `index.ts` always overwrites with `req.ip`, so clients can't spoof it. Set `TRUST_PROXY` when deployed behind a proxy.
- `bun run start` sets `NODE_ENV=production`; in production the server refuses a non-https `BETTER_AUTH_URL` and the seed refuses to create the dev agent.

## Client routing

- `ProtectedRoute` — requires a session, renders `Navbar` + `<Outlet />`.
- `AdminRoute` — nested inside `ProtectedRoute`; redirects non-admins to `/`.
- Admin-only pages go under `AdminRoute` in `App.tsx`; admin-only nav links are gated by Navbar's `isAdmin` prop.
- `/users` — admin user management page (currently a heading only).

## Dev accounts

Seeded from `server/.env` (`SEED_ADMIN_*`, `SEED_AGENT_*`):

- Admin: `SEED_ADMIN_EMAIL` in `server/.env`
- Agent: `agent@example.com` / `password123`
