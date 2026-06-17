-- UI rework: drop the INBOX status. Existing INBOX tasks become TODO.
--
-- Postgres cannot remove a value from an enum in place, so the type is recreated:
-- migrate the data, drop the column default that references the old type, swap the
-- type via a text round-trip cast (all remaining values exist in the new type),
-- restore the default, and drop the old type. ALTER COLUMN ... TYPE rebuilds the
-- dependent index (idx_tasks_status) automatically.
UPDATE tasks SET status = 'TODO' WHERE status = 'INBOX';

ALTER TABLE tasks ALTER COLUMN status DROP DEFAULT;
ALTER TYPE task_status RENAME TO task_status_old;
CREATE TYPE task_status AS ENUM ('TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED');
ALTER TABLE tasks
    ALTER COLUMN status TYPE task_status USING status::text::task_status;
ALTER TABLE tasks ALTER COLUMN status SET DEFAULT 'TODO';
DROP TYPE task_status_old;
