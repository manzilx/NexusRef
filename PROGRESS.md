# NexusRef — build progress

This document tracks what exists in the repository today against the roadmap in [`plan.md`](./plan.md). It is a living snapshot for engineers and stakeholders, not a substitute for `plan.md`.

---

## Phase 0: Planning & setup

| Checklist item (from plan) | Status | Primary locations |
|----------------------------|--------|-------------------|
| Requirements / roadmap | In repo | [`plan.md`](./plan.md) |
| Monorepo setup | Done | [`package.json`](./package.json), [`pnpm-lock.yaml`](./pnpm-lock.yaml), [`tsconfig.base.json`](./tsconfig.base.json), [`packages/domain/`](./packages/domain/), [`packages/db/`](./packages/db/), [`apps/web/`](./apps/web/) |
| Type safety & CI | Done — `pnpm typecheck` + `pnpm lint` (Next.js ESLint for `apps/web`) + `pnpm build` | [`.github/workflows/ci.yml`](./.github/workflows/ci.yml), [`package.json`](./package.json), [`apps/web/.eslintrc.json`](./apps/web/.eslintrc.json) |
| Local infrastructure stub | Done | [`docker-compose.yml`](./docker-compose.yml), [`.env.example`](./.env.example) |

---

## Phase 1: Core MVP

| Checklist item (from plan) | Status | Primary locations |
|----------------------------|--------|-------------------|
| **Auth + multi-tenancy** | **Partial** — tenant-scoped model, folder permissions, acting user via cookie; Microsoft Entra sign-in persists Graph token in JWT when credentials are real. **Placeholder Azure keys** do not register the Microsoft OAuth app (avoids broken sign-in). Optional **dev-only** `AUTH_DEV_INSECURE=true` gives a one-click session without Microsoft (no Graph mail token). Workspace identity stays actor-selected | Domain + [`packages/db/prisma/schema.prisma`](./packages/db/prisma/schema.prisma), [`apps/web/lib/session.ts`](./apps/web/lib/session.ts), [`apps/web/lib/auth-options.ts`](./apps/web/lib/auth-options.ts), [`apps/web/lib/server-runtime.ts`](./apps/web/lib/server-runtime.ts), [`apps/web/types/next-auth.d.ts`](./apps/web/types/next-auth.d.ts), [`apps/web/app/api/auth/[...nextauth]/route.ts`](./apps/web/app/api/auth/[...nextauth]/route.ts), [`apps/web/app/api/session/route.ts`](./apps/web/app/api/session/route.ts), [`apps/web/lib/workspace-store.ts`](./apps/web/lib/workspace-store.ts), [`apps/web/components/app-shell.tsx`](./apps/web/components/app-shell.tsx) |
| **Document upload / storage** | **Done** locally (disk + metadata in DB); **not** Azure Blob / S3 | [`apps/web/app/api/documents/route.ts`](./apps/web/app/api/documents/route.ts), uploads, vault UI |
| **Outlook integration** | **Partial (Graph)** — **Snapshot import:** latest inbox rows. **Delta sync:** `POST /api/outlook/sync-delta` on Inbox or Sent Items with Graph change tracking + Postgres dedupe. **Send:** outbound via mailbox, exported to folder (`Mail.Send`). Panels hidden until real Entra app credentials exist in env | [`apps/web/app/api/outlook/import/route.ts`](./apps/web/app/api/outlook/import/route.ts), [`apps/web/app/api/outlook/sync-delta/route.ts`](./apps/web/app/api/outlook/sync-delta/route.ts), [`apps/web/app/api/outlook/send/route.ts`](./apps/web/app/api/outlook/send/route.ts), [`apps/web/lib/outlook-graph-message.ts`](./apps/web/lib/outlook-graph-message.ts), [`packages/db/src/outlook-ingest.ts`](./packages/db/src/outlook-ingest.ts), [`apps/web/lib/microsoft-session.ts`](./apps/web/lib/microsoft-session.ts), [`apps/web/lib/create-communication.ts`](./apps/web/lib/create-communication.ts), [`apps/web/components/app-shell.tsx`](./apps/web/components/app-shell.tsx) |
| **Basic communication (threads)** | **Partial** — in-app threads + composer + AI drafts/post; **no** SMTP send/receive pipeline | `/api/communications`, `/api/drafts`, inbox UI |
| **Letter reference generator** | Done | `/api/references`, domain refs, workspace store |
| **Simple search (+ AI Phase 1 assist)** | Done — substring search merged across **expanded queries** via `POST /api/ai/search` (LLM keywords when configured, heuristic tokens offline); legacy `GET /api/search` kept | [`apps/web/app/api/ai/search/route.ts`](./apps/web/app/api/ai/search/route.ts), [`packages/domain/src/index.ts`](./packages/domain/src/index.ts) (`mergeSearchResults`), shell search bar |

### Phase 1 AI integrations (intentionally without pgvector/RAG infra)

| Capability | Detail |
|------------|--------|
| Assistive workspace search | Union of substring hits across model- or heuristic-expanded keyword lists |
| Copilot chat + project brief | `POST /api/ai/chat`, `POST /api/ai/project-brief` scoped to tenant/project snapshot |
| Thread summaries | Per-thread button → `POST /api/ai/summarize-thread` |
| Formal draft refinement | Template draft then optional prose rewrite (`/api/drafts` when `OPENAI_API_KEY`) |
| Tag suggestions on upload | Multipart flag `aiSuggestTags=true` (+ Document Vault checkbox) |
| Operational | [`apps/web/lib/ai-runtime.ts`](./apps/web/lib/ai-runtime.ts), `.env.example` `OPENAI_*` |

---

## Implemented beyond classic Phase 1 (per `plan.md` ordering)

| Theme | Primary locations |
|--------|-------------------|
| Workflows / approvals | `/api/workflows`, mutations, approvals UI |
| Audit trail | Prisma audit + `/api/audit` + sidebar |
| Security hygiene | [`apps/web/next.config.ts`](./apps/web/next.config.ts), robots, layout, `/api/health` |
| Smoke QA | [`scripts/smoke-db.mjs`](./scripts/smoke-db.mjs), `pnpm smoke:db` |
| Outlook delta sync (session + Postgres dedupe) | [`apps/web/app/api/outlook/sync-delta/route.ts`](./apps/web/app/api/outlook/sync-delta/route.ts), [`packages/db/src/outlook-ingest.ts`](./packages/db/src/outlook-ingest.ts) — unattended schedules still need stored refreshes or Graph subscriptions (next) |

---

## Not Phase 1 (still future vs `plan.md`)

- Postgres RLS enforced in DB · pgvector / semantic retrieval · Elasticsearch  
- Blob/S3 canonical storage · version diff viewer · real email transport  
- Outlook add-ins, calendar sync, WebSocket chat, OCR, marketplace, native PWA

---

## Repository map (by path) — supplementary

| Path | Role |
|------|------|
| [`apps/web/lib/create-communication.ts`](./apps/web/lib/create-communication.ts) | Shared thread creation + audit (communications + Outlook) |
| [`packages/db/src/outlook-ingest.ts`](./packages/db/src/outlook-ingest.ts) | Graph delta cursor + Outlook message dedupe rows |
| [`apps/web/lib/server-runtime.ts`](./apps/web/lib/server-runtime.ts) | Entra placeholder detection; optional dev insecure auth |
| [`apps/web/app/api/health/route.ts`](./apps/web/app/api/health/route.ts) | DB probe + `auth`/`readiness` snapshots (no secrets) |
| [`apps/web/lib/ai-runtime.ts`](./apps/web/lib/ai-runtime.ts) | OpenAI-compatible calls, search expansion, tags, summaries, guards |
| [`apps/web/app/api/ai/search/route.ts`](./apps/web/app/api/ai/search/route.ts) | Phase 1 assistive search |
| [`apps/web/app/api/ai/summarize-thread/route.ts`](./apps/web/app/api/ai/summarize-thread/route.ts) | AI thread summaries |

---

## How to update this file

When features ship or scope changes, edit the tables and keep [`plan.md`](./plan.md) authoritative for phased vision.
