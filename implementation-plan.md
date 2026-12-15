# Implementation Plan

## Phase 1 — Project Setup

- [ ] Initialize monorepo structure (`/client`, `/server`)
- [ ] Set up backend: Node.js + Express + TypeScript + Bun
- [ ] Set up frontend: React + TypeScript
- [ ] Configure ESLint and Prettier for both
- [ ] Set up PostgreSQL locally (Docker Compose for dev)
- [ ] Initialize Prisma and connect to PostgreSQL
- [ ] Create `.env` files and document required environment variables

---

## Phase 2 — Database Schema

- [ ] Define `User` model (id, name, email, password hash, role: admin/agent, createdAt)
- [ ] Define `Session` model (for database-backed auth sessions)
- [ ] Define `Ticket` model (id, subject, body, status, category, assignedTo, createdAt, updatedAt)
- [ ] Define `Message` model (id, ticketId, body, sender: customer/agent/ai, createdAt)
- [ ] Define `KnowledgeBase` model (id, title, content, createdAt)
- [ ] Run initial Prisma migration

---

## Phase 3 — Authentication

- [ ] Implement register endpoint (`POST /auth/register`) — admin only seeded on deploy
- [ ] Implement login endpoint (`POST /auth/login`) — returns session token
- [ ] Implement logout endpoint (`POST /auth/logout`)
- [ ] Store sessions in database, attach to requests via middleware
- [ ] Implement `requireAuth` middleware
- [ ] Implement `requireAdmin` middleware
- [ ] Frontend: login page
- [ ] Frontend: protected route wrapper
- [ ] Frontend: auth context / store (current user, session)

---

## Phase 4 — User Management (Admin)

- [x] `GET /admin/users` — list all agents (built as `GET /api/users`, lists all users)
- [ ] `POST /admin/users` — create a new agent (admin only)
- [ ] `PATCH /admin/users/:id` — update agent details
- [ ] `DELETE /admin/users/:id` — deactivate agent
- [ ] Frontend: user management page (admin only)
- [ ] Frontend: create agent form

---

## Phase 5 — Ticket Core (CRUD)

- [ ] `GET /tickets` — list tickets (with filters: status, category, assignedTo)
- [ ] `GET /tickets/:id` — get ticket detail with messages
- [ ] `POST /tickets` — create ticket manually
- [ ] `PATCH /tickets/:id` — update status, category, assignedTo
- [ ] `POST /tickets/:id/messages` — add a message to a ticket
- [ ] Frontend: ticket list page (sortable, filterable by status and category)
- [ ] Frontend: ticket detail page (thread view + reply box)
- [ ] Frontend: ticket status and category badges

---

## Phase 6 — Email Ingestion

- [ ] Choose email provider (SendGrid or Mailgun)
- [ ] Configure inbound email parsing (webhook)
- [ ] `POST /webhooks/email` — receive inbound email, parse sender/subject/body
- [ ] Create ticket from inbound email (dedup by email thread)
- [ ] Handle email reply threading (append message to existing ticket if thread matches)
- [ ] Secure webhook endpoint (signature verification)

---

## Phase 7 — AI Features

- [ ] Set up Claude API client (Anthropic SDK)
- [ ] AI classification: on ticket creation, classify into category (general question / technical question / refund request)
- [ ] AI summary: generate a short summary of the ticket content
- [ ] AI suggested reply: generate a draft reply based on ticket content and knowledge base
- [ ] Store AI outputs on the ticket (category, summary, suggestedReply)
- [ ] Frontend: display AI summary on ticket detail
- [ ] Frontend: display AI suggested reply in reply box (editable, agent can approve or rewrite)
- [ ] Frontend: show AI-assigned category with option to override

---

## Phase 8 — Dashboard

- [ ] `GET /dashboard/stats` — total tickets, open/resolved/closed counts, by category breakdown
- [ ] Frontend: dashboard page with stats cards
- [ ] Frontend: recent tickets list on dashboard
- [ ] Frontend: quick-filter links (e.g. "View all open tickets")

---

## Phase 9 — Knowledge Base

- [ ] `GET /knowledge-base` — list articles
- [ ] `POST /knowledge-base` — create article (admin only)
- [ ] `PATCH /knowledge-base/:id` — edit article
- [ ] `DELETE /knowledge-base/:id` — delete article
- [ ] Feed knowledge base content into AI suggested reply prompt
- [ ] Frontend: knowledge base management page (admin only)

---

## Phase 10 — Outbound Email (Agent Replies)

- [ ] Send email to customer when agent submits a reply
- [ ] Use ticket subject and thread ID to maintain email thread
- [ ] Frontend: confirmation that email was sent on reply submit

---

## Phase 11 — Docker & Deployment

- [ ] Write `Dockerfile` for backend
- [ ] Write `Dockerfile` for frontend (static build served via nginx)
- [ ] Write `docker-compose.yml` for local dev (backend, frontend, postgres)
- [ ] Write `docker-compose.prod.yml` (without local postgres, uses cloud DB)
- [ ] Choose cloud provider (Railway / Fly.io / AWS)
- [ ] Configure environment variables in cloud provider
- [ ] Set up CI/CD pipeline (GitHub Actions: build → test → deploy)
- [ ] Deploy and smoke test

---

## Backlog (Post-MVP)

- [ ] Email notifications to agents on new ticket
- [ ] Ticket assignment workflow
- [ ] Audit trail / activity log per ticket
- [ ] SLA timers and priority levels
- [ ] Multi-inbox support (billing@, support@, etc.)
- [ ] Attachment support in emails
