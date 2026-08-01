-- Category/Project rework (ADR-0011): task↔category and project↔category become
-- many-to-many. A task may have many categories (still one project); a project
-- "implies" categories that are seeded onto a task as defaults when the project
-- is chosen at creation.

-- 1. Link tables. ON DELETE CASCADE on the link FKs means deleting a category or
--    project simply de-assigns it (the link rows vanish) — tasks are never deleted.
CREATE TABLE task_categories (
    task_id     bigint NOT NULL REFERENCES tasks(id)      ON DELETE CASCADE,
    category_id bigint NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, category_id)
);
CREATE INDEX idx_task_categories_category ON task_categories(category_id);

-- project "implies" category (default-only; not otherwise enforced).
CREATE TABLE project_categories (
    project_id  bigint NOT NULL REFERENCES projects(id)   ON DELETE CASCADE,
    category_id bigint NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    PRIMARY KEY (project_id, category_id)
);
CREATE INDEX idx_project_categories_category ON project_categories(category_id);

-- 2. Backfill existing single-category assignments into the link tables.
INSERT INTO task_categories (task_id, category_id)
    SELECT id, category_id FROM tasks WHERE category_id IS NOT NULL;
INSERT INTO project_categories (project_id, category_id)
    SELECT id, category_id FROM projects WHERE category_id IS NOT NULL;

-- 3. Deleting a project now de-assigns it from tasks (single FK) instead of
--    blocking; templates likewise must not block category/project deletion.
ALTER TABLE tasks
    DROP CONSTRAINT tasks_project_id_fkey,
    ADD  CONSTRAINT tasks_project_id_fkey
         FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL;

ALTER TABLE task_templates
    DROP CONSTRAINT task_templates_category_id_fkey,
    ADD  CONSTRAINT task_templates_category_id_fkey
         FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL;
ALTER TABLE task_templates
    DROP CONSTRAINT task_templates_project_id_fkey,
    ADD  CONSTRAINT task_templates_project_id_fkey
         FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL;

-- 4. Drop the old single-category columns (replaced by the link tables).
ALTER TABLE tasks    DROP COLUMN category_id;
ALTER TABLE projects DROP COLUMN category_id;
