# ADR-0009: `scheduled_at` — planned execution time, distinct from `due_time`

Accepted · 2026-06 · implemented in Phase 5 (Flyway `V4`)

## Context

ADR-0007 declared `due_time` "the only scheduling field." In practice a task has
two independent temporal facts:

- **`due_time`** — the *deadline*: when the task is owed. Drives urgency labels
  ("Urgent" / "These days" / overdue) and "this week" filters.
- **`scheduled_at`** — when the user *plans to do* the task. This is the natural
  start time for a calendar event and is unrelated to the deadline (you might
  plan to do something today that isn't due for a month, or vice-versa).

Collapsing the two loses real information and makes calendar export ambiguous.

## Decision

Add `scheduled_at timestamptz NULL` to `tasks` (Flyway `V4`). Both timestamps are
nullable and independent; neither implies the other. No backfill — existing rows
get `NULL` (unscheduled).

It is a first-class field:
- Part of `Task` / `TaskInput` (PATCH replaces it like the other fields).
- Filterable in the AST (ADR-0008) with `before, after, between, is_null,
  not_null, within_days` (no `overdue` — "overdue to *do*" is not a meaningful
  notion; the deadline owns that).
- The start time for Google Calendar export (ADR-0010 / Phase 5). The deadline is
  surfaced in the event details, not as the event time.

## Consequences

- Revises ADR-0007's "only scheduling field" statement (CLAUDE.md domain
  essentials updated accordingly).
- Urgency labels and quick-add presets continue to stamp `due_time` only — they
  are about deadlines. Scheduling is set explicitly per task.
- Deferred: no state-machine link between `scheduled_at` and `status`; no
  recurrence (ADR scope unchanged).
