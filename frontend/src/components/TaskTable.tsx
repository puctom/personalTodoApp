import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Group,
  Loader,
  Menu,
  Pagination,
  Stack,
  Switch,
  Table,
  Text,
  Tooltip,
} from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import {
  IconCalendarPlus,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconPencil,
  IconPlus,
  IconX,
} from '@tabler/icons-react';
import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AddTaskRow } from './AddTaskRow';
import { TaskDescriptionField } from './TaskDescriptionField';
import {
  CategoriesEditor,
  DateEditor,
  PriorityEditor,
  ProjectEditor,
  TitleEditor,
} from './TaskFieldEditors';
import classes from './TaskTable.module.css';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type OnChangeFn,
  type Row,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { invalidateTasks, useFilteredTasks } from '../api/hooks';
import {
  TaskStatus,
  useDeleteTask,
  useListCategories,
  useListProjects,
  useUpdateTask,
  type Task,
  type TaskInput,
} from '../api/generated/todoApi';
import type { FilterAst } from '../lib/filterAst';
import { StatusControl } from './StatusControl';
import {
  calendarLinkProps,
  formatDateTimeShort,
  taskToInput,
  URGENCY_META,
  urgencyOf,
  type ViewLayout,
} from '../lib/task';

const columnHelper = createColumnHelper<Task>();

/**
 * Column widths (table-layout: fixed). Every column except Title is a fixed px
 * width; Title is left out so it absorbs the remaining space and stays the
 * largest column. Category/Project text clamps with ellipsis past their width.
 * Tune the px values here. The leading expander column is rendered outside the
 * TanStack columns (so those can stay memoized), so its width lives here too.
 */
const COLUMN_WIDTHS: Record<string, string> = {
  expander: '36px',
  categoryIds: '150px',
  projectId: '150px',
  status: '72px',
  // title: omitted on purpose → takes the remaining width (>= TITLE_MIN_PX)
  priority: '80px',
  dueTime: '140px',
  scheduledAt: '140px',
  actions: '48px',
};

/**
 * The table never shrinks below the sum of the fixed columns plus a Title floor;
 * narrower viewports scroll horizontally instead of collapsing Title to nothing.
 */
const TITLE_MIN_PX = 240;
const TABLE_MIN_WIDTH =
  Object.values(COLUMN_WIDTHS).reduce((sum, w) => sum + parseInt(w, 10), 0) + TITLE_MIN_PX;

/** Client-side pagination page size (applies to every task table). */
const PAGE_SIZE = 50;

/** Window for keeping recently finished tasks visible before they're hidden. */
const STALE_COMPLETED_DAYS = 3;

/**
 * A DONE/CANCELLED task counts as "stale" once it was finished more than
 * STALE_COMPLETED_DAYS ago. Recency = completion time; CANCELLED has no
 * completed_at, so it falls back to updated_at (≈ when it was cancelled).
 */
function isStaleCompleted(t: Task, cutoffMs: number): boolean {
  if (t.status !== TaskStatus.DONE && t.status !== TaskStatus.CANCELLED) return false;
  return new Date(t.completedAt ?? t.updatedAt).getTime() < cutoffMs;
}

/**
 * Due date with its urgency folded in (no separate column). Overdue colours the
 * whole date; the others append a small symbol badge. Full label on hover.
 */
function DueCell({ task }: { task: Task }) {
  const urgency = urgencyOf(task.dueTime);
  const meta = URGENCY_META[urgency];
  const dateStr = formatDateTimeShort(task.dueTime);
  const noWrap = { textTransform: 'none' as const };

  if (urgency === 'overdue') {
    return (
      <Tooltip label={meta.label} withArrow>
        {task.status === TaskStatus.TODO || task.status === TaskStatus.IN_PROGRESS ? (
          <Badge color={meta.color} variant="light" style={noWrap}>
            ! {dateStr}
          </Badge>
        ) : (
          <span>{dateStr}</span>
        )}
      </Tooltip>
    );
  }
  return (
    <Group gap="xs" wrap="nowrap">
      <span>{dateStr}</span>
      <Tooltip label={meta.label} withArrow>
        <Badge color={meta.color} variant="light" style={noWrap}>
          {meta.symbol}
        </Badge>
      </Tooltip>
    </Group>
  );
}

/**
 * One table cell that flips between a read-only display and an inline editor.
 * It owns the in-progress draft locally, so typing only re-renders this cell —
 * never the whole table. The pencil is revealed on cell hover (CSS); editing
 * shows the editor with save/cancel. `data-no-row-toggle` keeps clicks from
 * toggling row expansion.
 */
function EditableCell<T>({
  value,
  display,
  onSave,
  renderEditor,
  clamp,
}: {
  value: T;
  display: ReactNode;
  onSave: (draft: T) => Promise<unknown> | void;
  renderEditor: (draft: T, setDraft: (v: T) => void, save: () => void) => ReactNode;
  /** Clamp the display to ~2 lines with ellipsis (for long Category/Project text). */
  clamp?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<T>(value);

  function start() {
    setDraft(value);
    setEditing(true);
  }
  async function save() {
    setBusy(true);
    try {
      await onSave(draft);
      setEditing(false);
    } catch {
      // Keep editing so the user can retry; onSave surfaces the error toast.
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <Group gap={4} wrap="nowrap" data-no-row-toggle>
        {renderEditor(draft, setDraft, save)}
        <ActionIcon
          size="sm"
          variant="subtle"
          color="green"
          aria-label="Save"
          loading={busy}
          onClick={save}
        >
          <IconCheck size={16} />
        </ActionIcon>
        <ActionIcon
          size="sm"
          variant="subtle"
          color="gray"
          aria-label="Cancel"
          onClick={() => setEditing(false)}
        >
          <IconX size={16} />
        </ActionIcon>
      </Group>
    );
  }
  return (
    <Group gap={4} wrap="nowrap" className={classes.editable}>
      <span className={clamp ? classes.clamp : undefined}>{display}</span>
      <ActionIcon
        size="sm"
        variant="subtle"
        color="gray"
        aria-label="Edit field"
        className={classes.pencil}
        onClick={start}
      >
        <IconPencil size={14} />
      </ActionIcon>
    </Group>
  );
}

/**
 * A single task row (main row + optional detail panel), memoized so that editing
 * or expanding one task re-renders only that row. It re-renders only when its
 * task object changes (TanStack Query structural sharing keeps unchanged tasks'
 * references stable across refetches), its expanded flag flips, the columns are
 * rebuilt (`columnsToken`), or the layout changes (`colSpan`).
 */
const TaskRow = memo(
  function TaskRow({
    row,
    isExpanded,
    colSpan,
    onToggle,
    renderDetails,
  }: {
    row: Row<Task>;
    isExpanded: boolean;
    colSpan: number;
    /** Identity changes when columns are rebuilt; part of the memo comparison. */
    columnsToken: unknown;
    onToggle: (id: number) => void;
    renderDetails: (t: Task) => ReactNode;
  }) {
    const t = row.original;
    return (
      <>
        <Table.Tr
          className={classes.clickableRow}
          onClick={(e) => {
            // Toggle expansion unless the click landed on an interactive control.
            if (
              (e.target as HTMLElement).closest('button, a, input, textarea, [data-no-row-toggle]')
            ) {
              return;
            }
            onToggle(t.id);
          }}
          style={t.status === TaskStatus.DONE ? { opacity: 0.5 } : undefined}
        >
          <Table.Td>
            <ActionIcon
              variant="subtle"
              color="gray"
              aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
              onClick={() => onToggle(t.id)}
            >
              {isExpanded ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
            </ActionIcon>
          </Table.Td>
          {row.getVisibleCells().map((cell) => (
            <Table.Td key={cell.id}>
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </Table.Td>
          ))}
        </Table.Tr>
        {isExpanded && (
          <Table.Tr>
            <Table.Td colSpan={colSpan} bg="var(--mantine-color-default-hover)">
              {renderDetails(t)}
            </Table.Td>
          </Table.Tr>
        )}
      </>
    );
  },
  (prev, next) =>
    prev.row.original === next.row.original &&
    prev.isExpanded === next.isExpanded &&
    prev.colSpan === next.colSpan &&
    prev.columnsToken === next.columnsToken &&
    prev.onToggle === next.onToggle &&
    prev.renderDetails === next.renderDetails,
);

interface Props {
  filter: FilterAst | null;
  layout: ViewLayout;
  onLayoutChange: (layout: ViewLayout) => void;
  onEdit: (task: Task) => void;
  onDuplicate: (task: Task) => void;
  /** Hide DONE/CANCELLED tasks finished more than STALE_COMPLETED_DAYS ago. */
  hideStaleCompleted?: boolean;
}

export function TaskTable({
  filter,
  layout,
  onLayoutChange,
  onEdit,
  onDuplicate,
  hideStaleCompleted = false,
}: Props) {
  const qc = useQueryClient();
  // Measure the sticky toolbar so the sticky table header pins right below it.
  const { ref: toolbarRef, height: toolbarHeight } = useElementSize();
  const { data, isLoading, isError } = useFilteredTasks(filter);
  const visibleTasks = useMemo(() => {
    const all = data ?? [];
    if (!hideStaleCompleted) return all;
    const cutoff = Date.now() - STALE_COMPLETED_DAYS * 86_400_000;
    return all.filter((t) => !isStaleCompleted(t, cutoff));
  }, [data, hideStaleCompleted]);
  const hiddenCount = (data?.length ?? 0) - visibleTasks.length;
  // Stabilise the `?? []` fallbacks so `catName`/`columns` (and thus the memoized
  // rows) don't rebuild on every render.
  const categoriesData = useListCategories().data;
  const projectsData = useListProjects().data;
  const categories = useMemo(() => categoriesData ?? [], [categoriesData]);
  const projects = useMemo(() => projectsData ?? [], [projectsData]);
  const catName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const projName = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);

  // react-query returns stable mutate/mutateAsync refs, so callbacks built on
  // them can be memoized (which keeps the memoized columns/rows stable too).
  const { mutate: updateMutate, mutateAsync: updateMutateAsync } = useUpdateTask();
  const { mutate: deleteMutate } = useDeleteTask();

  // Inline add: a toolbar button reveals a blank AddTaskRow at the top of the body.
  const [adding, setAdding] = useState(false);

  // Client-side pagination, off by default (toggle in the toolbar). pageIndex is
  // controlled so a save/refetch keeps you on the current page (autoResetPageIndex
  // is off); we reset it ourselves below only when the filter/sort/toggles change,
  // and clamp it if the row count shrinks. When off, one giant page shows all rows.
  const [paginate, setPaginate] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const pageSize = paginate ? PAGE_SIZE : Number.MAX_SAFE_INTEGER;

  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const toggleExpanded = useCallback((id: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Save a single edited field by re-sending the whole task (PATCH is full-replace).
  // Returns a promise so EditableCell can stay open until the save resolves.
  const saveField = useCallback(
    async (t: Task, patch: Partial<TaskInput>) => {
      try {
        await updateMutateAsync({ id: t.id, data: { ...taskToInput(t), ...patch } });
        invalidateTasks(qc);
        notifications.show({ message: 'Task updated' });
      } catch (e) {
        notifications.show({ color: 'red', message: 'Could not save' });
        throw e;
      }
    },
    [updateMutateAsync, qc],
  );

  const markDone = useCallback(
    (t: Task) => {
      updateMutate(
        { id: t.id, data: { ...taskToInput(t), status: TaskStatus.DONE } },
        {
          onSuccess: () => {
            invalidateTasks(qc);
            notifications.show({ message: 'Marked done' });
          },
        },
      );
    },
    [updateMutate, qc],
  );

  const confirmDelete = useCallback(
    (t: Task) => {
      modals.openConfirmModal({
        title: 'Delete task',
        children: <Text size="sm">Delete “{t.title}”?</Text>,
        labels: { confirm: 'Delete', cancel: 'Cancel' },
        confirmProps: { color: 'red' },
        onConfirm: () =>
          deleteMutate(
            { id: t.id },
            {
              onSuccess: () => {
                invalidateTasks(qc);
                notifications.show({ message: 'Task deleted' });
              },
            },
          ),
      });
    },
    [deleteMutate, qc],
  );

  const renderDetails = useCallback(
    (t: Task) => (
      <Stack gap="sm">
        <TaskDescriptionField
          value={t.descriptionMd}
          onSave={(md) => saveField(t, { descriptionMd: md })}
        />
        <Group gap="xs">
          <Button size="xs" variant="light" component={Link} to={`/tasks/${t.id}`}>
            Open page
          </Button>
          <Button size="xs" variant="light" onClick={() => onEdit(t)}>
            Edit
          </Button>
          <Button size="xs" variant="light" onClick={() => onDuplicate(t)}>
            Duplicate
          </Button>
          {t.status !== TaskStatus.DONE && (
            <Button size="xs" variant="light" color="green" onClick={() => markDone(t)}>
              Mark done
            </Button>
          )}
          <Button size="xs" variant="light" {...calendarLinkProps(t)}>
            Add to Google Calendar
          </Button>
          <Button size="xs" variant="light" color="red" onClick={() => confirmDelete(t)}>
            Delete
          </Button>
        </Group>
      </Stack>
    ),
    [onEdit, onDuplicate, markDone, confirmDelete, saveField],
  );

  const columns = useMemo(
    () => [
      columnHelper.accessor('categoryIds', {
        header: 'Categories',
        enableSorting: false,
        cell: ({ row }) => {
          const t = row.original;
          const ids = t.categoryIds ?? [];
          return (
            <EditableCell<number[]>
              clamp
              value={ids}
              display={ids.length === 0 ? '—' : ids.map((id) => catName.get(id) ?? '?').join(', ')}
              onSave={(v) => saveField(t, { categoryIds: v })}
              renderEditor={(d, set) => (
                <CategoriesEditor value={d} onChange={set} categories={categories} />
              )}
            />
          );
        },
      }),
      columnHelper.accessor('projectId', {
        header: 'Project',
        cell: ({ row }) => {
          const t = row.original;
          return (
            <EditableCell<number | null>
              clamp
              value={t.projectId ?? null}
              display={t.projectId ? (projName.get(t.projectId) ?? '—') : '—'}
              onSave={(v) => saveField(t, { projectId: v })}
              renderEditor={(d, set) => (
                <ProjectEditor value={d} onChange={set} projects={projects} />
              )}
            />
          );
        },
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        cell: ({ row }) => <StatusControl task={row.original} />,
      }),
      columnHelper.accessor('title', {
        header: 'Title',
        cell: ({ row }) => {
          const t = row.original;
          return (
            <EditableCell<string>
              value={t.title}
              display={t.title}
              onSave={(v) => saveField(t, { title: v })}
              renderEditor={(d, set, save) => (
                <TitleEditor autoFocus value={d} onChange={set} onEnter={save} />
              )}
            />
          );
        },
      }),
      columnHelper.accessor('priority', {
        header: 'Priority',
        cell: ({ row }) => {
          const t = row.original;
          return (
            <EditableCell<number>
              value={t.priority}
              display={t.priority}
              onSave={(v) => saveField(t, { priority: v })}
              renderEditor={(d, set) => <PriorityEditor value={d} onChange={set} />}
            />
          );
        },
      }),
      columnHelper.accessor('dueTime', {
        header: 'Due',
        cell: ({ row }) => {
          const t = row.original;
          return (
            <EditableCell<string | null>
              value={t.dueTime ?? null}
              display={<DueCell task={t} />}
              onSave={(v) => saveField(t, { dueTime: v })}
              renderEditor={(d, set) => (
                <DateEditor defaultEndOfDay urgency value={d} onChange={set} />
              )}
            />
          );
        },
      }),
      columnHelper.accessor('scheduledAt', {
        header: 'Scheduled',
        cell: ({ row }) => {
          const t = row.original;
          return (
            <EditableCell<string | null>
              value={t.scheduledAt ?? null}
              display={
                <>
                  {formatDateTimeShort(t.scheduledAt)}
                  {t.scheduledAt && (
                    <Tooltip label="Add to calendar" withArrow>
                      <ActionIcon
                        size="sm"
                        ml={4}
                        variant="subtle"
                        color="gray"
                        className={classes.pencil}
                        aria-label="Add to calendar"
                        {...calendarLinkProps(t)}
                      >
                        <IconCalendarPlus size={14} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                </>
              }
              onSave={(v) => saveField(t, { scheduledAt: v })}
              renderEditor={(d, set) => <DateEditor value={d} onChange={set} />}
            />
          );
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: '',
        cell: ({ row }) => {
          const t = row.original;
          return (
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon variant="subtle" aria-label="Actions">
                  ⋯
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item component={Link} to={`/tasks/${t.id}`}>
                  Open page
                </Menu.Item>
                <Menu.Item onClick={() => onEdit(t)}>Edit…</Menu.Item>
                <Menu.Item onClick={() => onDuplicate(t)}>Duplicate</Menu.Item>
                {t.status !== TaskStatus.DONE && (
                  <Menu.Item onClick={() => markDone(t)}>Mark done</Menu.Item>
                )}
                <Menu.Item {...calendarLinkProps(t)}>Add to Google Calendar</Menu.Item>
                <Menu.Item color="red" onClick={() => confirmDelete(t)}>
                  Delete
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          );
        },
      }),
    ],
    [catName, projName, categories, projects, saveField, markDone, confirmDelete, onEdit, onDuplicate],
  );

  const sorting = layout.sorting ?? [];
  const columnVisibility = layout.columnVisibility ?? {};
  const onSortingChange: OnChangeFn<SortingState> = (updater) =>
    onLayoutChange({
      ...layout,
      sorting: typeof updater === 'function' ? updater(sorting) : updater,
    });
  const onColumnVisibilityChange: OnChangeFn<VisibilityState> = (updater) =>
    onLayoutChange({
      ...layout,
      columnVisibility: typeof updater === 'function' ? updater(columnVisibility) : updater,
    });

  const table = useReactTable({
    data: visibleTasks,
    columns,
    state: { sorting, columnVisibility, pagination: { pageIndex, pageSize } },
    onSortingChange,
    onColumnVisibilityChange,
    onPaginationChange: (updater) => {
      const next = typeof updater === 'function' ? updater({ pageIndex, pageSize }) : updater;
      setPageIndex(next.pageIndex);
    },
    autoResetPageIndex: false,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // +1 for the leading expander column (rendered outside the TanStack columns).
  const visibleColCount = table.getVisibleLeafColumns().length + 1;
  const pageCount = table.getPageCount();

  // Back to page 1 when the filter / sort / hide-toggle change (not on edits).
  const filterKey = JSON.stringify(filter);
  const sortKey = JSON.stringify(sorting);
  useEffect(() => setPageIndex(0), [filterKey, sortKey, hideStaleCompleted, paginate]);
  // Clamp if the row count shrank (e.g. a delete) below the current page.
  useEffect(() => {
    if (pageIndex > 0 && pageIndex >= pageCount) setPageIndex(Math.max(0, pageCount - 1));
  }, [pageIndex, pageCount]);

  if (isLoading) return <Loader />;
  if (isError) return <Text c="red">Failed to load tasks.</Text>;

  return (
    <Stack gap="xs">
      <Box ref={toolbarRef} className={classes.toolbar}>
        <Group justify="space-between">
          <Text size="sm" c="dimmed">
            {visibleTasks.length} tasks{hiddenCount > 0 ? ` (${hiddenCount} hidden)` : ''}
          </Text>
          <Group gap="xs">
            <Switch
              size="xs"
              label={`Paginate (${PAGE_SIZE}/page)`}
              checked={paginate}
              onChange={(e) => setPaginate(e.currentTarget.checked)}
            />
            <Button
              size="xs"
              variant="light"
              leftSection={<IconPlus size={14} />}
              onClick={() => setAdding(true)}
              disabled={adding}
            >
              Add task
            </Button>
            <Menu closeOnItemClick={false} position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon variant="default" aria-label="Columns">
                  ☰
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>Columns</Menu.Label>
                {table
                  .getAllLeafColumns()
                  .filter((col) => col.id !== 'actions')
                  .map((col) => (
                    <Menu.Item key={col.id}>
                      <Switch
                        size="xs"
                        label={
                          typeof col.columnDef.header === 'string' ? col.columnDef.header : col.id
                        }
                        checked={col.getIsVisible()}
                        onChange={col.getToggleVisibilityHandler()}
                      />
                    </Menu.Item>
                  ))}
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </Box>

      <Table
        striped
        highlightOnHover
        withTableBorder
        stickyHeader
        stickyHeaderOffset={toolbarHeight}
        style={{ tableLayout: 'fixed', width: '100%', minWidth: TABLE_MIN_WIDTH }}
      >
        <Table.Thead>
          {table.getHeaderGroups().map((hg) => (
            <Table.Tr key={hg.id}>
              <Table.Th style={{ width: COLUMN_WIDTHS.expander }} />
              {hg.headers.map((header) => {
                const sortable = header.column.getCanSort() && header.column.id !== 'actions';
                const sorted = header.column.getIsSorted();
                return (
                  <Table.Th
                    key={header.id}
                    onClick={sortable ? header.column.getToggleSortingHandler() : undefined}
                    style={{
                      width: COLUMN_WIDTHS[header.column.id],
                      cursor: sortable ? 'pointer' : 'default',
                      userSelect: 'none',
                    }}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                    {sorted === 'asc' ? ' ▲' : sorted === 'desc' ? ' ▼' : ''}
                  </Table.Th>
                );
              })}
            </Table.Tr>
          ))}
        </Table.Thead>
        <Table.Tbody>
          {adding && (
            <AddTaskRow
              columnIds={['expander', ...table.getVisibleLeafColumns().map((c) => c.id)]}
              colSpan={visibleColCount}
              categories={categories}
              projects={projects}
              onClose={() => setAdding(false)}
            />
          )}
          {table.getRowModel().rows.map((row) => (
            <TaskRow
              key={row.id}
              row={row}
              isExpanded={expanded.has(row.original.id)}
              colSpan={visibleColCount}
              columnsToken={columns}
              onToggle={toggleExpanded}
              renderDetails={renderDetails}
            />
          ))}
        </Table.Tbody>
      </Table>

      {pageCount > 1 && (
        <Group justify="center">
          <Pagination
            size="sm"
            total={pageCount}
            value={pageIndex + 1}
            onChange={(p) => setPageIndex(p - 1)}
          />
        </Group>
      )}
    </Stack>
  );
}
