# LendLoop — Neighborhood Tool Library

> **Borrow what you need. Lend what you don't.**

LendLoop is a full-stack neighborhood tool-lending application built with **Next.js (App Router)**, **TypeScript**, **Clerk**, **Convex**, and **n8n** (Docker).

---

## Features

- **Public Catalog (`/`):** Read-only list of available tools showing **name and category only** (owner details are stripped server-side), plus a Clerk sign-in button.
- **Authenticated Workspace:**
  - Browse all tools with live availability and category filters (`Power Tools`, `Garden`, `Kitchen`, `Camping`, `Automotive`, `Other`).
  - Create, edit, and delete your own tool listings (`My Listings`).
  - Request to borrow tools for a specific date range (`My Requests`).
  - Approve, decline, or mark loans as returned (`Incoming Requests`).
  - Live automation activity badges (e.g., `Reminder sent 2h ago`).
- **Role-Based Access Control (Enforced in Convex Functions):**
  - `user`: Can create, edit, and delete **only their own listings**, and act **only on requests involving their own tools**.
  - `admin`: Can remove any listing, view all loans, and toggle **Trusted Lender** status on any user.
- **Bidirectional n8n Automations:**
  - `request-notification.json`: Triggered via HMAC-signed webhook when a borrow request is created or changes status.
  - `overdue-reminders.json`: Daily scheduled workflow that fetches overdue loans from Convex HTTP endpoints, sends reminders, and writes back reminder status idempotently.
  - `error-handler.json`: Dedicated n8n Error Trigger workflow so failed executions are captured and never fail silently.

---

## Local Setup

### 1. Prerequisites
- Node.js 20+
- Docker & Docker Compose (for self-hosted n8n)
- Free [Clerk](https://clerk.com) and [Convex](https://convex.dev) accounts

### 2. Environment Variables
Copy `.env.example` to `.env.local` and `.env`:

```bash
cp .env.example .env.local
cp .env.example .env
```

Fill in:
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` from Clerk
- `CLERK_JWT_ISSUER_DOMAIN` (Clerk JWT template named `convex`)
- `NEXT_PUBLIC_CONVEX_URL` and `CONVEX_HTTP_URL` from `npx convex dev`
- `N8N_WEBHOOK_SECRET` (generate with `openssl rand -hex 32`)
- `N8N_ENCRYPTION_KEY` (generate with `openssl rand -hex 32`)
- `ADMIN_EMAILS` (comma-separated admin email addresses)

Also set `CLERK_JWT_ISSUER_DOMAIN`, `N8N_WEBHOOK_SECRET`, `N8N_REQUEST_WEBHOOK_URL`, and `ADMIN_EMAILS` in your Convex deployment environment variables.

### 3. Start Convex & Next.js

```bash
npm install
npx convex dev
# In a second terminal:
npm run dev
```

### 4. Start Self-Hosted n8n (Docker)

```bash
docker compose up -d
```

Open `http://localhost:5678`, import the three workflow JSON files from `n8n/workflows/`:
1. `n8n/workflows/error-handler.json`
2. `n8n/workflows/request-notification.json`
3. `n8n/workflows/overdue-reminders.json`

Activate all three workflows.

---

## Architecture

```
Next.js (App Router + Clerk Auth)
        │  JWT (applicationID: "convex")
        ▼
Convex Backend (Schema, RBAC Queries/Mutations, Internal Actions)
        │  HMAC-SHA256 Signed Webhook (X-LendLoop-Signature + Timestamp)
        ▼
n8n (Docker) ──▶ Notification Channel (Email / Slack / Logged Mock)
        │
        └── Daily Schedule ──▶ GET /api/loans/overdue (HMAC-verified)
                           └── POST /api/loans/mark-reminder-sent (HMAC + Idempotency Key)
```

---

## Security & Data-Minimization Decisions

1. **Server-Side RBAC:** Every query and mutation calls `requireUser(ctx)` or `requireAdmin(ctx)` via `ctx.auth.getUserIdentity()`. Ownership (`tool.ownerId === user._id` and `loan.ownerId === user._id`) is enforced inside Convex functions, never just hidden in the UI.
2. **Public Data Minimization:** `api.tools.listPublicTools` returns only `_id`, `name`, and `category` for available tools—no owner IDs, names, emails, or loan history are ever sent to unauthenticated clients.
3. **Minimal Webhook Payloads:** Outbound webhooks to n8n include only the fields needed to render the notification (`loanId`, `status`, `toolName`, `startDate`, `endDate`, `actorName`, `recipientName`).
4. **Bidirectional HMAC + Replay Protection:** Both Convex → n8n and n8n → Convex requests sign `${timestamp}.${rawBody}` using HMAC-SHA256 (`convex/lib/hmac.ts`) and reject signatures older than 5 minutes.
5. **Idempotent Write-Backs:** Overdue reminder write-backs use a deterministic `idempotencyKey` (`${loanId}:${asOfDate}`) indexed in `automationEvents` (`by_idempotency_key`) so retries never duplicate reminder records.
6. **Zero Hardcoded Secrets:** All secrets are injected via environment variables in `.env.local` / Docker / Convex Dashboard and never stored in code or exported n8n JSONs.

---

## What I Would Change for Production

1. **Clerk Webhook User Lifecycle:** Sync user profile updates and account deletions via signed Clerk Svix webhooks instead of relying only on client-side `syncUser` on login.
2. **Rate Limiting & Abuse Protection:** Add per-user rate limiting on borrow requests and tool creation, plus IP rate limiting on Convex HTTP routes.
3. **Alerting & Dead-Letter Queue:** Wire `error-handler.json` to PagerDuty/Slack/Sentry and store failed outbound webhooks in a retryable dead-letter table with exponential backoff.
4. **Pagination & Full-Text Search:** Replace `.collect()` queries with Convex cursor pagination (`.paginate()`) and search indexes as neighborhood listings grow.
5. **Audit Log Retention:** Export `automationEvents` and admin moderation actions to immutable append-only storage with retention policies.
