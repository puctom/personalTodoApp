import { useQuery, type QueryClient } from '@tanstack/react-query';
import type { FilterAst } from '../lib/filterAst';
import { queryTasks, type SavedViewInputFilter } from './generated/todoApi';

/** All task-list queries live under this prefix so one invalidate refreshes them. */
export const TASKS_KEY = ['tasks'] as const;

export function invalidateTasks(qc: QueryClient) {
  return qc.invalidateQueries({ queryKey: TASKS_KEY });
}

/**
 * Tasks matching a filter AST, as a cacheable query over POST /api/tasks/query.
 * (orval models POST as a mutation; we wrap the raw fn in useQuery instead.)
 */
export function useFilteredTasks(filter: FilterAst | null) {
  return useQuery({
    queryKey: [...TASKS_KEY, 'query', filter],
    queryFn: ({ signal }) =>
      queryTasks({ filter: filter as SavedViewInputFilter }, undefined, signal),
  });
}
