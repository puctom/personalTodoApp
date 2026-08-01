# CLAUDE.md

Single-user personal TODO app. Owner reviews every diff; work in small
increments (one migration / endpoint / component per change). Decisions live
in `docs/adr/` — follow them; to change one, propose a new ADR first.
The application is for personal use, to be developed quickly and provide control over the features to me.
It is not to be overengineered, but I am a Computer Science Master’s student at a TOP European 
university so part of this project should be learning some CS concepts. It is crucial to not overengineer 
this applciation but also not dumb it down using some poor technologies, e.g. I'm not scared of Spring but we don't need to make it overcomplicated. The goal is to build a working app quickly, such that later modifications are possible on a short notice.

## Stack (fixed)
- Backend: Java 21, Spring Boot 3, Gradle (Kotlin DSL), package-by-feature
- Data: PostgreSQL, Flyway (plain SQL, `backend/src/main/resources/db/migration/`), jOOQ with codegen
- API: contract-first — `backend/openapi.yaml` is source of truth; generate Java server interfaces + TS client
- Frontend: React + TS + Vite, TanStack Table/Query, Mantine
- Auth: Postgres-backed sessions, httpOnly/Secure/SameSite cookie, Argon2id; single seeded user, no registration
- Deploy (Phase 4): Docker Compose on Hetzner VPS, nginx + certbot, GitHub Actions → GHCR → SSH deploy

## Hard rules
1. For the time being **Never add JPA / Hibernate / Spring Data JPA** (ADR-0002).
2. Schema change = new Flyway migration + jOOQ regen. Never edit applied migrations.
3. API change = edit `openapi.yaml`, then regenerate. Never hand-edit generated code (lives in `src/generated/`, not committed).
4. All SQL via jOOQ DSL, parameterized. No string-concatenated SQL — especially in the filter compiler (ADR-0008).
5. Every task query is scoped `user_id = ?` and `deleted_at IS NULL`, conjoined outside any user-supplied filter.
6. Descriptions stored as raw Markdown; rendered sanitized (rehype-sanitize) on the frontend.
7. Tests: unit-test the filter compiler densely; integration tests via Testcontainers (real Postgres, no DB mocks).
8. Justify every new dependency in the commit message.

## Domain essentials (ADR-0007)
- `due_time` (nullable timestamptz) is the deadline — a task without a deadline is legal.
- `scheduled_at` (nullable timestamptz, ADR-0009) is when the user plans to do the task — distinct from `due_time`; it's the calendar-event start time.
- "Urgent"/"These days"/"Long shot" are UI-only labels derived from `due_time` at render time; never stored.
- Quick-add presets (`task_templates`) stamp a concrete `due_time` offset; they are never stored labels.
- `categories` (flat) and `projects` (archivable) are separate tables. Task↔category is many-to-many (`task_categories`); a project *implies* categories (`project_categories`) seeded onto a task at creation only — defaults, not enforced (ADR-0011). Task still has one project. Deletes de-assign (link CASCADE / `project_id` SET NULL), never cascade to tasks.
- Status enum TODO/IN_PROGRESS/DONE/CANCELLED (INBOX dropped in V5); transition enforcement deferred.
- Task links: symmetric relates-to, single row, `from_id < to_id`.
- Saved views: name + filter AST (JSONB, spec in ADR-0008) + layout JSONB (TanStack state, opaque to backend); homepage shows N views stacked.

## Deferred — do not implement unless asked
Recurrence, status state machine, multi-tenant features (registration/sharing),
Google Calendar API push, WYSIWYG editor, Redis, queues, GraphQL, Kubernetes.

## Phasing
1. Skeleton: Compose+Postgres, Flyway V1 (ADR-0007), jOOQ codegen, `/healthz`, `GET /api/tasks` end-to-end, CI (build/test/codegen-freshness).
2. CRUD + quick-add presets + table with column visibility + Markdown preview.
3. Filter AST compiler (ADR-0008) + per-column filter UI + saved views + multi-view homepage.
4. Auth, VPS, nginx/certbot, CD, backups (pg_dump+restic) **with scripted restore test**.
5. Task links UI, ICS feed, Postgres FTS.

## Conventions
Records for DTOs · constructor injection · no Lombok · conventional commits ·
Spotless (google-java-format) + ESLint/Prettier enforced in CI · frontend
talks only through the generated client wrapped in TanStack Query hooks ·
view/layout state persists server-side, not localStorage.
