# ADR-0008: Filter AST

Accepted · 2026-06 · implemented in Phase 3

Saved-view filters are a JSON AST (stored in `saved_views.filter_ast`),
compiled on the backend to a jOOQ `Condition`. The UI starts with
AND-of-per-column conditions, but the representation supports arbitrary
boolean nesting from day one — no second query language later.

## Grammar
```
Node     := BoolNode | CondNode
BoolNode := { "op": "and"|"or", "children": [Node, ...] }   // 1..N
          | { "op": "not", "child": Node }
CondNode := { "field": Field, "cmp": Cmp, "value": Value }
```

## Fields × comparators (v1)
| Field | Type | Comparators |
|---|---|---|
| status | enum | eq, neq, in, not_in |
| kind | enum | eq, neq |
| priority | int 0–3 | eq, neq, gte, lte, in |
| category_id, project_id | id | eq, neq, in, not_in, is_null, not_null |
| title, description | text | contains (ILIKE, escaped), eq (title only) |
| location | text | contains, is_null |
| due_date | date | eq, before, after, between, is_null, not_null, **within_days** (≤ today+N), **overdue** (no value) |
| scheduled_at, completed_at | timestamptz | before, after, between, is_null, not_null |
| estimate_minutes | int | lte, gte, is_null |

Relative comparators evaluate against `CURRENT_DATE` at query time — this is
what makes "this week" a live view instead of a rotting label (ADR-0007).

## Compiler contract
- Validate before compiling, schema-driven (one field→type→comparators
  table, not ad-hoc ifs): unknown field/cmp, type mismatch, depth > 10,
  nodes > 100 → HTTP 400 with precise error.
- Output a jOOQ `Condition`; the service layer ALWAYS conjoins
  `user_id = ? AND deleted_at IS NULL` **outside** the compiled condition —
  the AST can never widen scope.
- `contains` escapes `%`, `_`, `\` before building the ILIKE pattern.
- Tests: densest suite in the project — per-comparator SQL rendering,
  nesting/negation, validation rejections; stretch: property-based (jqwik)
  random valid ASTs compile and execute on Testcontainers Postgres.

## Examples
```json
{ "op": "and", "children": [
  { "field": "status",   "cmp": "not_in",      "value": ["DONE","CANCELLED"] },
  { "field": "due_date", "cmp": "within_days", "value": 7 } ] }
```
```json
{ "op": "or", "children": [
  { "field": "kind",     "cmp": "eq",      "value": "CONTINUING" },
  { "field": "due_date", "cmp": "overdue" } ] }
```

## Layout JSON (`saved_views.layout`, backend-opaque, size-limited)
```json
{ "columnVisibility": {"location": false},
  "columnOrder": ["title","status","due_date","priority"],
  "sorting": [{"id": "due_date", "desc": false}] }
```

**Deferred:** link-based filtering, FTS comparator (Phase 5), view sharing.
