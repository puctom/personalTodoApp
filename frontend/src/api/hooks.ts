import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { FilterAst } from '../lib/filterAst';
import { taskToInput } from '../lib/task';
import {
  queryTasks,
  updateTask,
  TaskStatus,
  type SavedViewInputFilter,
  type Task,
} from './generated/todoApi';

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

/**
 * Set a task's status with an optimistic update so the UI reacts instantly, then
 * reconciles with the server (PATCH is full-replace, so we resend the whole task).
 * Every cached task list under TASKS_KEY (Work table + Home cards) is patched in
 * place; on error we roll back, and on settle we invalidate to converge.
 */
export function useSetTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ task, status }: { task: Task; status: TaskStatus }) =>
      updateTask(task.id, { ...taskToInput(task), status }),
    onMutate: async ({ task, status }) => {
      await qc.cancelQueries({ queryKey: TASKS_KEY });
      const snapshot = qc.getQueriesData<Task[]>({ queryKey: TASKS_KEY });
      const now = new Date().toISOString();
      qc.setQueriesData<Task[]>({ queryKey: TASKS_KEY }, (old) =>
        old?.map((t) =>
          t.id === task.id
            ? { ...t, status, completedAt: status === TaskStatus.DONE ? (t.completedAt ?? now) : null }
            : t,
        ),
      );
      return { snapshot };
    },
    onError: (_err, _vars, ctx) => {
      ctx?.snapshot?.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSettled: () => invalidateTasks(qc),
  });
}
