-- V2: development seed.
-- Auth lands in Phase 4 (ADR-0005); until then the app operates as a single
-- hardcoded user_id = 1. This seed creates that user plus their default
-- quick-add templates and a few sample tasks so GET /api/tasks returns data.
-- On a fresh database the first identity value is 1, so this user is id 1 —
-- matching the hardcoded id in the service layer. Replace with the real
-- CLI/env-seeded user when auth is implemented.

INSERT INTO users (username, password_hash)
VALUES ('dev', 'DEV-PLACEHOLDER-NOT-A-REAL-HASH');   -- becomes id 1

-- Quick-add presets (ADR-0007). They stamp a concrete due_time = now + offset
-- at apply time; the labels are not stored on the task.
INSERT INTO task_templates (user_id, label, due_offset_days, default_priority, position) VALUES
    (1, 'These days', 7,    1, 0),
    (1, 'Urgent',     2,    2, 1),
    (1, 'Long shot',  NULL, 0, 2);

-- Sample tasks: one due soon, one overdue, one with no deadline (all legal).
INSERT INTO tasks (user_id, title, description_md, status, priority, due_time) VALUES
    (1, 'Finish Phase 1 skeleton',
        'Wire up **Flyway**, jOOQ codegen and the first `GET /api/tasks`.',
        'IN_PROGRESS', 2, now() + interval '1 day'),
    (1, 'Buy groceries',
        'Milk, eggs, coffee.',
        'TODO', 1, now() - interval '1 day'),
    (1, 'Read Designing Data-Intensive Applications',
        'No deadline — a long shot to chip away at.',
        'INBOX', 0, NULL);
