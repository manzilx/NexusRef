# NexusRef — build progress

This document tracks what exists in the repository today against the roadmap in [`plan.md`](./plan.md). It is a living snapshot for engineers and stakeholders, not a substitute for `plan.md`.

---

## Phase 0: Planning & setup

| Checklist item (from plan) | Status | Primary locations |
|----------------------------|--------|-------------------|
| Requirements / roadmap | In repo | [`plan.md`](./plan.md) |
| Monorepo setup | Done | [`package.json`](./package.json), [`pnpm-lock.yaml`](./pnpm-lock.yaml), [`tsconfig.base.json`](./tsconfig.base.json), [`packages/domain/`](./packages/domain/), [`packages/db/`](./packages/db/), [`apps/web/`](./apps/web/) |
| Type safety & CI | Partial — `typecheck` + `build` in CI; no dedicated ESLint job in app yet | [`.github/workflows/ci.yml`](./.github/workflows/ci.yml), [`package.json`](./package.json) |
| Local infrastructure stub | Done | [`docker-compose.yml`](./docker-compose.yml), [`.env.example`](./.env.example) |

---

## Phase 1: Core MVP

| Checklist item (from plan) | Status | Primary locations |
|----------------------------|--------|-------------------|
| **Auth + multi-tenancy** | **Partial** — tenant-scoped model, folder permissions, acting user via session cookie and APIs, Microsoft Entra ID route foundation; **not** fully mapped from signed-in Microsoft users yet | [`packages/domain/src/index.ts`](./packages/domain/src/index.ts), [`packages/db/prisma/schema.prisma`](./packages/db/prisma/schema.prisma), [`apps/web/lib/session.ts`](./apps/web/lib/session.ts), [`apps/web/lib/auth-options.ts`](./apps/web/lib/auth-options.ts), [`apps/web/app/api/auth/[...nextauth]/route.ts`](./apps/web/app/api/auth/[...nextauth]/route.ts), [`apps/web/app/api/session/route.ts`](./apps/web/app/api/session/route.ts), [`apps/web/lib/workspace-store.ts`](./apps/web/lib/workspace-store.ts), [`apps/web/components/app-shell.tsx`](./apps/web/components/app-shell.tsx) |
| **Document upload / storage** | **Done** for local disk + metadata in DB; **not** Azure Blob / S3 | [`apps/web/app/api/documents/route.ts`](./apps/web/app/api/documents/route.ts), [`apps/web/app/api/documents/[id]/route.ts`](./apps/web/app/api/documents/[id]/route.ts), [`apps/web/app/api/documents/[id]/file/route.ts`](./apps/web/app/api/documents/[id]/file/route.ts), [`apps/web/lib/uploads.ts`](./apps/web/lib/uploads.ts), [`packages/db/src/mutations.ts`](./packages/db/src/mutations.ts), [`apps/web/components/app-shell.tsx`](./apps/web/components/app-shell.tsx), [`apps/web/app/globals.css`](./apps/web/app/globals.css) |
| **Outlook import** | **Not started** | — |
| **Basic communication (email threads)** | **Partial** — in-app threads, composer, drafts; **not** real email transport or Microsoft Graph | [`apps/web/app/api/communications/route.ts`](./apps/web/app/api/communications/route.ts), [`apps/web/app/api/drafts/route.ts`](./apps/web/app/api/drafts/route.ts), [`apps/web/components/app-shell.tsx`](./apps/web/components/app-shell.tsx) |
| **Letter reference generator** | **Done** in product surface (preview, API, allocation path) | [`apps/web/app/api/references/route.ts`](./apps/web/app/api/references/route.ts), [`packages/domain/src/index.ts`](./packages/domain/src/index.ts), [`apps/web/lib/workspace-store.ts`](./apps/web/lib/workspace-store.ts), [`apps/web/components/app-shell.tsx`](./apps/web/components/app-shell.tsx) |
| **Simple search** | **Done** — server search with client fallback, debouncing, and search-aware workflow filtering | [`apps/web/app/api/search/route.ts`](./apps/web/app/api/search/route.ts), [`packages/domain/src/index.ts`](./packages/domain/src/index.ts), [`apps/web/components/app-shell.tsx`](./apps/web/components/app-shell.tsx), [`apps/web/app/globals.css`](./apps/web/app/globals.css) |

---

## Implemented beyond Phase 1 (per `plan.md` ordering)

These capabilities align more with later phases in the written roadmap but are already present:

| Theme | Primary locations |
|--------|-------------------|
| Workflows / approvals | [`apps/web/app/api/workflows/route.ts`](./apps/web/app/api/workflows/route.ts), [`packages/db/src/mutations.ts`](./packages/db/src/mutations.ts), [`apps/web/components/app-shell.tsx`](./apps/web/components/app-shell.tsx), [`packages/domain/src/index.ts`](./packages/domain/src/index.ts) |
| AI copilot / draft UX | [`apps/web/components/app-shell.tsx`](./apps/web/components/app-shell.tsx), [`apps/web/app/api/drafts/route.ts`](./apps/web/app/api/drafts/route.ts) |
| Audit trail (persistence + UI) | [`packages/db/prisma/schema.prisma`](./packages/db/prisma/schema.prisma), [`packages/db/src/audit.ts`](./packages/db/src/audit.ts), [`apps/web/lib/audit-log.ts`](./apps/web/lib/audit-log.ts), [`apps/web/app/api/audit/route.ts`](./apps/web/app/api/audit/route.ts), [`packages/domain/src/index.ts`](./packages/domain/src/index.ts), [`apps/web/components/app-shell.tsx`](./apps/web/components/app-shell.tsx) |
| Security & deploy hygiene | [`apps/web/next.config.ts`](./apps/web/next.config.ts) (response headers), [`apps/web/app/robots.ts`](./apps/web/app/robots.ts), [`apps/web/app/layout.tsx`](./apps/web/app/layout.tsx) (viewport / theme color), [`apps/web/app/api/health/route.ts`](./apps/web/app/api/health/route.ts) |
| Database-backed smoke QA | [`scripts/smoke-db.mjs`](./scripts/smoke-db.mjs), [`package.json`](./package.json) (`smoke:db`) |
| Microsoft Entra ID auth foundation | [`apps/web/lib/auth-options.ts`](./apps/web/lib/auth-options.ts), [`apps/web/app/api/auth/[...nextauth]/route.ts`](./apps/web/app/api/auth/[...nextauth]/route.ts), [`apps/web/types/next-auth.d.ts`](./apps/web/types/next-auth.d.ts), [`.env.example`](./.env.example) |

---

## Repository map (by path)

| Path | Role |
|------|------|
| [`plan.md`](./plan.md) | Roadmap and phase definitions |
| [`PROGRESS.md`](./PROGRESS.md) | This progress snapshot |
| [`package.json`](./package.json) | Root scripts and workspace config |
| [`docker-compose.yml`](./docker-compose.yml) | Local Postgres |
| [`.env.example`](./.env.example) | Environment template |
| [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) | CI: install, typecheck, build |
| [`scripts/smoke-db.mjs`](./scripts/smoke-db.mjs) | End-to-end database smoke test for health, communication creation, upload, document update/download, workflow update, and audit |
| [`apps/web/app/page.tsx`](./apps/web/app/page.tsx) | App entry |
| [`apps/web/app/layout.tsx`](./apps/web/app/layout.tsx) | Root layout, metadata, viewport |
| [`apps/web/app/globals.css`](./apps/web/app/globals.css) | Global styles |
| [`apps/web/app/robots.ts`](./apps/web/app/robots.ts) | `robots.txt` route |
| [`apps/web/components/app-shell.tsx`](./apps/web/components/app-shell.tsx) | Main shell: modules, search, composer, notifications, copy-to-clipboard, refresh wiring |
| [`apps/web/next.config.ts`](./apps/web/next.config.ts) | Next.js config and security headers |
| [`apps/web/lib/workspace-store.ts`](./apps/web/lib/workspace-store.ts) | Workspace snapshot load/write bridge |
| [`apps/web/lib/session.ts`](./apps/web/lib/session.ts) | Acting-user session resolution |
| [`apps/web/lib/audit-log.ts`](./apps/web/lib/audit-log.ts) | Audit event recording |
| [`apps/web/lib/uploads.ts`](./apps/web/lib/uploads.ts) | Upload filesystem helpers |
| [`apps/web/app/api/workspace/route.ts`](./apps/web/app/api/workspace/route.ts) | Workspace API |
| [`apps/web/app/api/search/route.ts`](./apps/web/app/api/search/route.ts) | Search API |
| [`apps/web/app/api/session/route.ts`](./apps/web/app/api/session/route.ts) | Session API |
| [`apps/web/app/api/references/route.ts`](./apps/web/app/api/references/route.ts) | Reference API |
| [`apps/web/app/api/communications/route.ts`](./apps/web/app/api/communications/route.ts) | Create communication thread |
| [`apps/web/app/api/drafts/route.ts`](./apps/web/app/api/drafts/route.ts) | Draft generation API |
| [`apps/web/app/api/documents/route.ts`](./apps/web/app/api/documents/route.ts) | Document upload |
| [`apps/web/app/api/documents/[id]/route.ts`](./apps/web/app/api/documents/[id]/route.ts) | Document PATCH / DELETE |
| [`apps/web/app/api/documents/[id]/file/route.ts`](./apps/web/app/api/documents/[id]/file/route.ts) | Document file download |
| [`apps/web/app/api/workflows/route.ts`](./apps/web/app/api/workflows/route.ts) | Workflow API |
| [`apps/web/app/api/audit/route.ts`](./apps/web/app/api/audit/route.ts) | Audit list API |
| [`apps/web/app/api/health/route.ts`](./apps/web/app/api/health/route.ts) | Health API |
| [`apps/web/app/api/auth/[...nextauth]/route.ts`](./apps/web/app/api/auth/[...nextauth]/route.ts) | Auth.js / NextAuth route for Microsoft Entra ID |
| [`apps/web/lib/auth-options.ts`](./apps/web/lib/auth-options.ts) | Microsoft Entra ID provider configuration |
| [`packages/domain/src/index.ts`](./packages/domain/src/index.ts) | Shared domain types, seed snapshot, search, references, audit labels, permissions |
| [`packages/db/prisma/schema.prisma`](./packages/db/prisma/schema.prisma) | Database schema |
| [`packages/db/src/client.ts`](./packages/db/src/client.ts) | Prisma client |
| [`packages/db/src/snapshot.ts`](./packages/db/src/snapshot.ts) | Load full snapshot from DB |
| [`packages/db/src/mutations.ts`](./packages/db/src/mutations.ts) | DB mutations |
| [`packages/db/src/audit.ts`](./packages/db/src/audit.ts) | Audit persistence helpers |
| [`packages/db/src/seed.ts`](./packages/db/src/seed.ts) | Database seed |
| [`packages/db/src/index.ts`](./packages/db/src/index.ts) | DB package public exports |

---

## How to update this file

When you ship a feature or change scope, adjust the tables above and keep [`plan.md`](./plan.md) as the authoritative phase definitions. If a row moves from “Partial” to “Done,” cite the PR or date in your team’s usual process (optional line under the table).
