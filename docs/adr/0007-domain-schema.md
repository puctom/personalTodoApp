# ADR-0007: Domain model & schema v1

Accepted · 2026-06 · basis for Flyway `V1__init.sql`

Only `due_time` (nullable timestamptz — a task without a deadline is legal)
and `estimate_minutes`. *(Revised by ADR-0009: a separate `scheduled_at` — when
the user plans to do the task — was added in Phase 5; `due_time` is the
deadline, not the only scheduling field.)* "These days" / "Urgent" / "Long shot" are UI-only
labels derived from `due_time` at render time; they are never stored.
Quick-add presets live in `task_templates` and stamp a concrete `due_time`
offset; "this week" is a saved filter, never stored state.

Other decisions: categories flat and separate from archivable projects; soft
delete on `tasks` only; symmetric relates-to links stored once
(`from_id < to_id`); status enum transition enforcement deferred (INBOX dropped
in Flyway `V5` — recreated the enum as TODO/IN_PROGRESS/DONE/CANCELLED, default TODO);
descriptions = raw Markdown. `updated_at` maintained in application code,
not triggers. Postgres enums over text+CHECK (values are stable).

```sql
CREATE TABLE users (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username      text NOT NULL UNIQUE,
    password_hash text NOT NULL,                      -- Argon2id
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
    id         text PRIMARY KEY,                      -- 256-bit random, base64url
    user_id    bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL
);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

CREATE TABLE categories (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    bigint NOT NULL REFERENCES users(id),
    name       text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, name)
);

CREATE TABLE projects (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     bigint NOT NULL REFERENCES users(id),
    category_id bigint REFERENCES categories(id),
    name        text NOT NULL,
    archived    boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, name)
);

CREATE TYPE task_status AS ENUM ('INBOX','TODO','IN_PROGRESS','DONE','CANCELLED');

CREATE TABLE tasks (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id          bigint NOT NULL REFERENCES users(id),
    category_id      bigint REFERENCES categories(id),
    project_id       bigint REFERENCES projects(id),
    title            text NOT NULL,
    description_md   text NOT NULL DEFAULT '',
    location         text,
    status           task_status NOT NULL DEFAULT 'INBOX',
    priority         smallint NOT NULL DEFAULT 1 CHECK (priority BETWEEN 0 AND 3),
    due_time         timestamptz,
    estimate_minutes integer CHECK (estimate_minutes > 0),
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    completed_at     timestamptz,
    deleted_at       timestamptz                       -- soft delete
);
CREATE INDEX idx_tasks_user_active ON tasks(user_id)           WHERE deleted_at IS NULL;
CREATE INDEX idx_tasks_due         ON tasks(user_id, due_time) WHERE deleted_at IS NULL;
CREATE INDEX idx_tasks_status      ON tasks(user_id, status)   WHERE deleted_at IS NULL;

CREATE TABLE task_links (
    from_task_id bigint NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    to_task_id   bigint NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    created_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (from_task_id, to_task_id),
    CHECK (from_task_id < to_task_id)
);

CREATE TABLE saved_views (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     bigint NOT NULL REFERENCES users(id),
    name        text NOT NULL,
    filter_ast  jsonb NOT NULL,                        -- ADR-0008
    layout      jsonb NOT NULL DEFAULT '{}',           -- TanStack state, opaque
    on_homepage boolean NOT NULL DEFAULT false,
    position    integer NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, name)
);

CREATE TABLE task_templates (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id          bigint NOT NULL REFERENCES users(id),
    label            text NOT NULL,
    due_offset_days  integer,                          -- NULL = no deadline
    default_priority smallint CHECK (default_priority BETWEEN 0 AND 3),
    category_id      bigint REFERENCES categories(id),
    project_id       bigint REFERENCES projects(id),
    position         integer NOT NULL DEFAULT 0,
    UNIQUE (user_id, label)
);
```

Seed defaults (`V2__seed_templates.sql`, per user at creation): These days
(+7d) · Urgent (+2d, prio 2) · Long shot (no date, prio 0).
