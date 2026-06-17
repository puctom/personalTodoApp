// Hand-written types + helpers for the filter AST (ADR-0008). The contract keeps
// the AST free-form, so the editable UI works with these types and compiles to /
// parses from the JSON the backend validates.

export type CmpKey =
  | 'eq'
  | 'neq'
  | 'in'
  | 'not_in'
  | 'gte'
  | 'lte'
  | 'is_null'
  | 'not_null'
  | 'contains'
  | 'before'
  | 'after'
  | 'between'
  | 'within_days'
  | 'overdue'
  | 'matches'
  | 'has_any'
  | 'has_all'
  | 'exact'
  | 'none_of';

export type FieldKind = 'status' | 'int' | 'id' | 'category' | 'text' | 'timestamp';

export interface FieldMeta {
  key: string;
  label: string;
  kind: FieldKind;
  cmps: CmpKey[];
}

/** Mirrors the backend Field table (app.todo.filter.Field). */
export const FIELDS: FieldMeta[] = [
  { key: 'status', label: 'Status', kind: 'status', cmps: ['eq', 'neq', 'in', 'not_in'] },
  { key: 'priority', label: 'Priority', kind: 'int', cmps: ['eq', 'neq', 'gte', 'lte', 'in'] },
  { key: 'category', label: 'Category', kind: 'category', cmps: ['has_any', 'has_all', 'exact', 'none_of', 'is_null', 'not_null'] },
  { key: 'project_id', label: 'Project', kind: 'id', cmps: ['eq', 'neq', 'in', 'not_in', 'is_null', 'not_null'] },
  { key: 'title', label: 'Title', kind: 'text', cmps: ['contains', 'eq'] },
  { key: 'description', label: 'Description', kind: 'text', cmps: ['contains'] },
  { key: 'location', label: 'Location', kind: 'text', cmps: ['contains', 'is_null'] },
  { key: 'due_time', label: 'Due', kind: 'timestamp', cmps: ['within_days', 'overdue', 'before', 'after', 'between', 'is_null', 'not_null'] },
  { key: 'scheduled_at', label: 'Scheduled', kind: 'timestamp', cmps: ['within_days', 'before', 'after', 'between', 'is_null', 'not_null'] },
  { key: 'completed_at', label: 'Completed', kind: 'timestamp', cmps: ['before', 'after', 'between', 'is_null', 'not_null'] },
  { key: 'estimate_minutes', label: 'Estimate (min)', kind: 'int', cmps: ['lte', 'gte', 'is_null'] },
  { key: 'search', label: 'Search', kind: 'text', cmps: ['matches'] },
];

export const CMP_LABELS: Record<CmpKey, string> = {
  eq: 'is',
  neq: 'is not',
  in: 'is any of',
  not_in: 'is none of',
  gte: '≥',
  lte: '≤',
  is_null: 'is empty',
  not_null: 'is not empty',
  contains: 'contains',
  before: 'before',
  after: 'after',
  between: 'between',
  within_days: 'within N days',
  overdue: 'overdue',
  matches: 'full-text',
  has_any: 'has any of',
  has_all: 'has all of',
  exact: 'is exactly',
  none_of: 'has none of',
};

export type Arity = 'none' | 'single' | 'array' | 'pair';

const ARRAY_CMPS: CmpKey[] = ['in', 'not_in', 'has_any', 'has_all', 'exact', 'none_of'];

export function arityOf(cmp: CmpKey): Arity {
  if (cmp === 'is_null' || cmp === 'not_null' || cmp === 'overdue') return 'none';
  if (ARRAY_CMPS.includes(cmp)) return 'array';
  if (cmp === 'between') return 'pair';
  return 'single';
}

export function fieldMeta(key: string): FieldMeta | undefined {
  return FIELDS.find((f) => f.key === key);
}

// --- UI condition model -------------------------------------------------------

export interface BuilderCond {
  uid: string; // local row id
  field: string;
  cmp: CmpKey;
  value: unknown; // single value, array, or [a,b] for between
}

export type CondNode = { field: string; cmp: string; value?: unknown };
export type BoolNode = { op: 'and' | 'or' | 'not'; children?: FilterAst[]; child?: FilterAst };
export type FilterAst = BoolNode | CondNode;

function complete(c: BuilderCond): boolean {
  switch (arityOf(c.cmp)) {
    case 'none':
      return true;
    case 'array':
      return Array.isArray(c.value) && c.value.length > 0;
    case 'pair':
      return Array.isArray(c.value) && c.value.length === 2 && c.value.every((v) => v != null && v !== '');
    default:
      return c.value != null && c.value !== '';
  }
}

/** Compile complete builder rows into an AND-of-conditions AST (null = no filter). */
export function compile(conds: BuilderCond[]): FilterAst | null {
  const nodes: CondNode[] = conds.filter(complete).map((c) => {
    const node: CondNode = { field: c.field, cmp: c.cmp };
    if (arityOf(c.cmp) !== 'none') node.value = c.value;
    return node;
  });
  if (nodes.length === 0) return null;
  return nodes.length === 1 ? nodes[0] : { op: 'and', children: nodes };
}

function isCond(n: FilterAst): n is CondNode {
  return (n as CondNode).field !== undefined;
}

/** Parse a saved filter back into editable rows, or null if it isn't a flat AND. */
export function parse(ast: FilterAst | null | undefined): BuilderCond[] | null {
  if (ast == null) return [];
  const toRow = (n: CondNode): BuilderCond => ({
    uid: crypto.randomUUID(),
    field: n.field,
    cmp: n.cmp as CmpKey,
    value: n.value ?? null,
  });
  if (isCond(ast)) return [toRow(ast)];
  if (ast.op === 'and' && ast.children && ast.children.every(isCond)) {
    return (ast.children as CondNode[]).map(toRow);
  }
  return null; // nested / or / not — not editable in the simple builder
}

export const STATUSES = ['TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED'];
