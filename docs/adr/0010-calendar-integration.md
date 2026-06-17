# ADR-0010: Calendar integration strategy

Accepted · 2026-06 · Approach 1 implemented in Phase 5

## Context

Tasks carry a `scheduled_at` (ADR-0009) — a natural calendar event. We want to
get tasks into the user's calendar without over-building. Three mechanisms were
considered, and they are complementary, not exclusive.

## Decision

**Now — Approach 1: Google Calendar template URL (frontend-only).** A button
builds a `https://calendar.google.com/calendar/render?action=TEMPLATE&...` URL
pre-filled from the task (title, details incl. the deadline, location, and
`dates` from `scheduled_at` → `scheduled_at + estimate_minutes`, default 30 min).
Opening it lands on Google's event editor; the user hits Save. Zero backend, zero
secrets, stateless, no sync. Lives in `lib/task.googleCalendarUrl`; surfaced in
the task row menu and the edit modal.

Notes:
- Start time is `scheduled_at`, **not** `due_time` — the deadline is informational
  and goes in the event details.
- No `scheduled_at` → omit `dates` so Google lets the user pick the time.

## Roadmap (deferred — not built yet)

- **Approach 2: backend OAuth push (true one-click).** `POST
  /api/tasks/{id}/export` → backend calls the Google Calendar API with a stored
  refresh token, persists `gcal_event_id`, flips the button to "Open in
  Calendar". Synchronous/blocking, no queues. Requires a Google Cloud OAuth
  client (kept in "testing" with the single user as the only tester), server-side
  secret + refresh-token storage (ties into the deploy-secrets TODO), and a
  Flyway migration adding `gcal_event_id text`. This is the "Google Calendar API
  push" item still listed as deferred in CLAUDE.md; building it gets its own ADR
  acceptance.
- **ICS subscription feed.** A read-only `text/calendar` feed (tasks with
  `scheduled_at`/`due_time`) the user subscribes to once; auto-updates. Auth via a
  per-user opaque token in the URL (calendar clients can't send the session
  cookie). Originally the planned Phase 5 calendar item; kept on the roadmap.

## Consequences

- Approach 1 is throwaway-cheap and reversible; no schema or API surface beyond
  `scheduled_at`.
- Approaches 2 and the ICS feed remain deferred; both need their own increment.
