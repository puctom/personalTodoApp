-- V1: initial schema (ADR-0007).
-- user_id is on every user-data table from day one so adding users later
-- (ADR-0005) is a feature, not a migration.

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

CREATE TYPE task_status AS ENUM ('INBOX', 'TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED');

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
