import type { SortingState } from '@tanstack/react-table';
import type { Task, TaskInput } from '../api/generated/todoApi';

/** Persisted table layout for a saved view (saved_views.layout, ADR-0008). */
export interface ViewLayout {
  columnVisibility?: Record<string, boolean>;
  sorting?: SortingState;
}

export type Urgency = 'overdue' | 'urgent' | 'these-days' | 'long-shot';

/**
 * UI-only urgency derived from due_time at render (ADR-0007); never stored.
 * Thresholds mirror the seeded presets: Urgent +2d, These days +7d.
 */
export function urgencyOf(dueTime?: string | null): Urgency {
  if (!dueTime) return 'long-shot';
  const days = (new Date(dueTime).getTime() - Date.now()) / 86_400_000;
  if (days < 0) return 'overdue';
  if (days <= 2) return 'urgent';
  if (days <= 7) return 'these-days';
  return 'long-shot';
}

export const URGENCY_META: Record<Urgency, { label: string; color: string }> = {
  overdue: { label: 'Overdue', color: 'red' },
  urgent: { label: 'Urgent', color: 'orange' },
  'these-days': { label: 'These days', color: 'blue' },
  'long-shot': { label: 'Long shot', color: 'gray' },
};

/** Map a Task to the full-replace TaskInput (PATCH sends every editable field). */
export function taskToInput(t: Task): TaskInput {
  return {
    title: t.title,
    descriptionMd: t.descriptionMd,
    location: t.location,
    status: t.status,
    priority: t.priority,
    dueTime: t.dueTime,
    estimateMinutes: t.estimateMinutes,
    categoryId: t.categoryId,
    projectId: t.projectId,
  };
}

export function formatDateTime(iso?: string | null): string {
  return iso ? new Date(iso).toLocaleString() : '—';
}
