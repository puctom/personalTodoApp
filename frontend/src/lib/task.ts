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

export const URGENCY_META: Record<Urgency, { label: string; color: string; symbol: string }> = {
  overdue: { label: 'Overdue', color: 'red', symbol: '!' },
  urgent: { label: 'Urgent', color: 'orange', symbol: 'U' },
  'these-days': { label: 'These days', color: 'blue', symbol: '~' },
  'long-shot': { label: 'Long shot', color: 'gray', symbol: 'LS' },
};

/**
 * Mantine input `styles` that tint a field with a theme color, so the due editors
 * echo the coloured urgency badges shown in the table. `undefined` → no tint.
 */
export function tintInputStyles(color: string | undefined) {
  if (!color) return undefined;
  return {
    input: {
      color: `var(--mantine-color-${color}-8)`,
      backgroundColor: `var(--mantine-color-${color}-0)`,
      borderColor: `var(--mantine-color-${color}-4)`,
    },
  };
}

/** Map a Task to the full-replace TaskInput (PATCH sends every editable field). */
export function taskToInput(t: Task): TaskInput {
  return {
    title: t.title,
    descriptionMd: t.descriptionMd,
    location: t.location,
    status: t.status,
    priority: t.priority,
    dueTime: t.dueTime,
    scheduledAt: t.scheduledAt,
    estimateMinutes: t.estimateMinutes,
    categoryIds: t.categoryIds,
    projectId: t.projectId,
  };
}

export function formatDateTime(iso?: string | null): string {
  return iso ? new Date(iso).toLocaleString() : '—';
}

/** Compact table format: no seconds; year shown only when not the current year. */
export function formatDateTimeShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const opts: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return d.toLocaleString(undefined, opts);
}

// --- Google Calendar export (ADR-0010, Approach 1: frontend-only template URL) -

/** Fields needed to build a calendar event. */
type CalendarTask = Pick<
  Task,
  'title' | 'descriptionMd' | 'location' | 'dueTime' | 'scheduledAt' | 'estimateMinutes'
>;

/** Google's `dates` format: UTC, no separators (e.g. 20260620T090000Z). */
function gcalDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/**
 * A Google Calendar "create event" template URL, pre-filled from a task. Opening
 * it lands on Google's event editor; the user hits Save (no backend, no sync).
 * Start = scheduled_at (when you plan to do it); end = +estimate (default 30 min);
 * the deadline goes in the details. No scheduled_at → no `dates`, so Google lets
 * you pick the time.
 */
export function googleCalendarUrl(t: CalendarTask): string {
  const q = ['action=TEMPLATE', `text=${encodeURIComponent(t.title)}`];
  const details: string[] = [];
  if (t.descriptionMd) details.push(t.descriptionMd);
  if (t.dueTime) details.push(`Deadline: ${new Date(t.dueTime).toLocaleString()}`);
  if (details.length) q.push(`details=${encodeURIComponent(details.join('\n\n'))}`);
  if (t.location) q.push(`location=${encodeURIComponent(t.location)}`);
  if (t.scheduledAt) {
    const start = new Date(t.scheduledAt);
    const end = new Date(start.getTime() + (t.estimateMinutes ?? 30) * 60_000);
    q.push(`dates=${gcalDate(start)}/${gcalDate(end)}`);
  }
  return `https://calendar.google.com/calendar/render?${q.join('&')}`;
}

/**
 * Anchor props for any "add to calendar" affordance (menu item, button, icon).
 * Spread onto a Mantine polymorphic component so the link target and safe-rel
 * attributes are defined once: `<Button {...calendarLinkProps(task)}>…</Button>`.
 */
export function calendarLinkProps(t: CalendarTask) {
  return {
    component: 'a',
    href: googleCalendarUrl(t),
    target: '_blank',
    rel: 'noopener noreferrer',
  } as const;
}
