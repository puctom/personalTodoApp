-- Phase 5: full-text search over a task's title + description (ADR-0008 FTS comparator).
--
-- A generated column keeps the tsvector in sync with the source columns with no
-- triggers. The two-argument to_tsvector(regconfig, text) form is IMMUTABLE
-- (the one-arg form depends on a session GUC and is only STABLE), which is the
-- requirement for a STORED generated column. title and description_md are both
-- NOT NULL, so the concatenation is never null.
ALTER TABLE tasks
    ADD COLUMN search_vec tsvector
    GENERATED ALWAYS AS (to_tsvector('english', title || ' ' || description_md)) STORED;

-- GIN is the index of choice for @@ tsquery membership tests.
CREATE INDEX idx_tasks_search ON tasks USING gin (search_vec);
