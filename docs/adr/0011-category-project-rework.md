# ADR-0011: Many-to-many categories & project→category implications

Accepted · 2026-06 · implemented in Phase 5 (Flyway `V6`)

## Context

ADR-0007 gave a task a single `category_id` and a project a single `category_id`.
In practice a task belongs to several categories at once, and a project should
*suggest* a set of categories rather than carry one. Categories and projects are
independent entities that deserve real management (CRUD), not just inline-create.

## Decision

- **Task ↔ Category is many-to-many** (`task_categories`). A task still has exactly
  one project (`tasks.project_id`).
- **Project "implies" categories** (`project_categories`). The implication is a
  *default-only* convenience: when a project is chosen **at task creation**, its
  implied categories are seeded onto the new task (applied client-side, in the
  form and quick-add, so they are visible and removable before save). It is not
  enforced afterward — categories can be added or removed on a task freely, and a
  task's categories are never auto-changed when its project changes on edit.
- **Deletes de-assign, never cascade to tasks.** The link-table FKs are
  `ON DELETE CASCADE` on `category_id`/`project_id`, and `tasks.project_id` is
  `ON DELETE SET NULL` (templates' FKs too). So deleting a category/project is a
  single delete; assignments vanish and tasks are untouched.
- **Full CRUD** for categories and projects (rename, delete) on a dedicated
  management route (`/manage`, react-router). The project→category implications
  are edited there too.
- **Set-like category filtering** (ADR-0008): the `category` filter field replaces
  the old single `category_id`, with `has_any`, `has_all`, `exact`, `none_of`,
  and `is_null`/`not_null` (= empty / non-empty). Compiled to correlated
  `EXISTS`/`COUNT` subqueries over `task_categories`, parameterized.
- **Migration** (`V6`) backfills existing single-category assignments into both
  link tables, then drops `tasks.category_id` and `projects.category_id`.

## Consequences

- `Task.categoryId` → `Task.categoryIds: bigint[]`; `Project.categoryId` →
  `Project.categoryIds` (implied). PATCH on a task full-replaces its categories.
- `task_templates.category_id` stays single for now (a quick-add default); a task
  created via quick-add gets that default plus the project's implied categories.
- Saved-view filters that used the old `category_id` field need updating to the
  new `category` set comparators (acceptable; dev data).
- Deferred: per-category colours/icons, category hierarchy, template multi-category.
