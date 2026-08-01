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
| priority | int 0–3 | eq, neq, gte, lte, in |
| project_id | id | eq, neq, in, not_in, is_null, not_null |
| category | id-set (ADR-0011) | has_any, has_all, exact, none_of, is_null (=empty), not_null (=non-empty) |
| title, description | text | contains (ILIKE, escaped), eq (title only) |
| location | text | contains, is_null |
| due_time | timestamptz | before, after, between, is_null, not_null, **within_days** (≤ today+N), **overdue** (no value) |
| scheduled_at | timestamptz | before, after, between, is_null, not_null, within_days (ADR-0009) |
| completed_at | timestamptz | before, after, between, is_null, not_null |
| estimate_minutes | int | lte, gte, is_null |
| search | full-text | **matches** (Phase 5) |

Relative comparators evaluate against `now()` / `CURRENT_DATE` at query time —
this is what makes "this week" a live view instead of a rotting label
(ADR-0007).

`search` is a synthetic field, not a column: `matches` compiles to
`search_vec @@ websearch_to_tsquery('english', :q)`, where `search_vec` is a
STORED generated `tsvector` over `title || ' ' || description_md` with a GIN
index (Flyway `V3`). It is stemmed and language-aware — `payments` matches
`payment` — unlike `title/description contains`, which is a literal escaped
ILIKE. `websearch_to_tsquery` accepts user-facing syntax (quoted phrases, `or`,
leading `-`) and never errors on malformed input; the query text is bound, the
regconfig + operator are static SQL (hard rule 4).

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
  { "field": "due_time", "cmp": "within_days", "value": 7 } ] }
```
```json
{ "op": "or", "children": [
  { "field": "priority", "cmp": "gte",     "value": 2 },
  { "field": "due_time", "cmp": "overdue" } ] }
```

## Layout JSON (`saved_views.layout`, backend-opaque, size-limited)
```json
{ "columnVisibility": {"location": false},
  "columnOrder": ["title","status","due_time","priority"],
  "sorting": [{"id": "due_time", "desc": false}] }
```

**Deferred:** link-based filtering, view sharing.
