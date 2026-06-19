import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Group,
  Loader,
  Menu,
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
import { Fragment, useState, type ReactNode } from 'react';
import { MarkdownEditor } from './MarkdownEditor';
import { MarkdownView } from './MarkdownView';
import {
  CategoriesEditor,
  DateEditor,
  PriorityEditor,
  ProjectEditor,
  StatusEditor,
  TitleEditor,
} from './TaskFieldEditors';
import classes from './TaskTable.module.css';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type OnChangeFn,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { invalidateTasks, useFilteredTasks } from '../api/hooks';
import {
  TaskStatus,
  useCreateTask,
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

function blankTaskInput(): TaskInput {
  return {
    title: '',
    descriptionMd: '',
    location: null,
    status: TaskStatus.TODO,
    priority: 0,
    dueTime: null,
    scheduledAt: null,
    estimateMinutes: null,
    categoryIds: [],
    projectId: null,
  };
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

/** Editable task fields exposed for per-cell inline editing. */
type EditableField = 'title' | 'priority' | 'dueTime' | 'scheduledAt' | 'categoryIds' | 'projectId';

/**
 * One table cell that flips between a read-only display and an inline editor.
 * The pencil is revealed on cell hover (CSS); editing shows the editor with
 * save/cancel. `data-no-row-toggle` keeps clicks from toggling row expansion.
 */
function EditableCell({
  editing,
  saving,
  display,
  editor,
  onEdit,
  onSave,
  onCancel,
}: {
  editing: boolean;
  saving: boolean;
  display: ReactNode;
  editor: ReactNode;
  onEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  if (editing) {
    return (
      <Group gap={4} wrap="nowrap" data-no-row-toggle>
        {editor}
        <ActionIcon size="sm" variant="subtle" color="green" aria-label="Save" loading={saving} onClick={onSave}>
          <IconCheck size={16} />
        </ActionIcon>
        <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Cancel" onClick={onCancel}>
          <IconX size={16} />
        </ActionIcon>
      </Group>
    );
  }
  return (
    <Group gap={4} wrap="nowrap" className={classes.editable}>
      <span>{display}</span>
      <ActionIcon
        size="sm"
        variant="subtle"
        color="gray"
        aria-label="Edit field"
        className={classes.pencil}
        onClick={onEdit}
      >
        <IconPencil size={14} />
      </ActionIcon>
    </Group>
  );
}

interface Props {
  filter: FilterAst | null;
  layout: ViewLayout;
  onLayoutChange: (layout: ViewLayout) => void;
  onEdit: (task: Task) => void;
  onDuplicate: (task: Task) => void;
}

export function TaskTable({ filter, layout, onLayoutChange, onEdit, onDuplicate }: Props) {
  const qc = useQueryClient();
  // Measure the sticky toolbar so the sticky table header pins right below it.
  const { ref: toolbarRef, height: toolbarHeight } = useElementSize();
  const { data, isLoading, isError } = useFilteredTasks(filter);
  const tasks = data ?? [];
  const categories = useListCategories().data ?? [];
  const projects = useListProjects().data ?? [];
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const projName = new Map(projects.map((p) => [p.id, p.name]));

  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const createTask = useCreateTask();

  // Inline add: a toolbar button reveals a blank row at the top of the body;
  // saving creates the task, which then sorts into its natural position.
  const [adding, setAdding] = useState(false);
  const [addDraft, setAddDraft] = useState<TaskInput>(blankTaskInput);

  function openAdd() {
    setAddDraft(blankTaskInput());
    setAdding(true);
  }
  function cancelAdd() {
    setAdding(false);
    setAddDraft(blankTaskInput());
  }
  function patchAdd(p: Partial<TaskInput>) {
    setAddDraft((d) => ({ ...d, ...p }));
  }
  function saveAdd() {
    const title = addDraft.title.trim();
    if (!title) return;
    createTask.mutate(
      { data: { ...addDraft, title } },
      {
        onSuccess: () => {
          invalidateTasks(qc);
          notifications.show({ message: 'Task created' });
          cancelAdd();
        },
        onError: () => notifications.show({ color: 'red', message: 'Could not create task' }),
      },
    );
  }

  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  function toggleExpanded(id: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Per-cell inline edit: a hover-revealed pencil turns a single field into an
  // input, edited against a draft and saved via the normal full-replace PATCH.
  const [editingCell, setEditingCell] = useState<{ id: number; field: EditableField } | null>(null);
  const [draft, setDraft] = useState<TaskInput | null>(null);

  const isEditing = (id: number, field: EditableField) =>
    editingCell?.id === id && editingCell.field === field;

  function enterEdit(t: Task, field: EditableField) {
    setEditingCell({ id: t.id, field });
    setDraft(taskToInput(t));
  }
  function cancelEdit() {
    setEditingCell(null);
    setDraft(null);
  }
  function patchDraft(p: Partial<TaskInput>) {
    setDraft((d) => (d ? { ...d, ...p } : d));
  }
  function saveEdit(id: number) {
    if (!draft) return;
    updateTask.mutate(
      { id, data: draft },
      {
        onSuccess: () => {
          invalidateTasks(qc);
          notifications.show({ message: 'Task updated' });
          cancelEdit();
        },
        onError: () => notifications.show({ color: 'red', message: 'Could not save' }),
      },
    );
  }

  function markDone(t: Task) {
    updateTask.mutate(
      { id: t.id, data: { ...taskToInput(t), status: TaskStatus.DONE } },
      {
        onSuccess: () => {
          invalidateTasks(qc);
          notifications.show({ message: 'Marked done' });
        },
      },
    );
  }

  function confirmDelete(t: Task) {
    modals.openConfirmModal({
      title: 'Delete task',
      children: <Text size="sm">Delete “{t.title}”?</Text>,
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: () =>
        deleteTask.mutate(
          { id: t.id },
          {
            onSuccess: () => {
              invalidateTasks(qc);
              notifications.show({ message: 'Task deleted' });
            },
          },
        ),
    });
  }

  function renderDetails(t: Task) {
    return (
      <Stack gap="sm">
        {t.descriptionMd.trim() ? (
          <MarkdownView>{t.descriptionMd}</MarkdownView>
        ) : (
          <Text c="dimmed" size="sm">
            No description.
          </Text>
        )}
        <Group gap="xs">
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
    );
  }

  const columns = [
    columnHelper.display({
      id: 'expander',
      header: '',
      cell: ({ row }) => (
        <ActionIcon
          variant="subtle"
          color="gray"
          aria-label={expanded.has(row.original.id) ? 'Collapse details' : 'Expand details'}
          onClick={() => toggleExpanded(row.original.id)}
        >
          {expanded.has(row.original.id) ? (
            <IconChevronDown size={16} />
          ) : (
            <IconChevronRight size={16} />
          )}
        </ActionIcon>
      ),
    }),
    columnHelper.accessor('categoryIds', {
      header: 'Categories',
      enableSorting: false,
      cell: ({ row }) => {
        const t = row.original;
        const ids = t.categoryIds ?? [];
        return (
          <EditableCell
            editing={isEditing(t.id, 'categoryIds')}
            saving={updateTask.isPending}
            onEdit={() => enterEdit(t, 'categoryIds')}
            onSave={() => saveEdit(t.id)}
            onCancel={cancelEdit}
            display={ids.length === 0 ? '—' : ids.map((id) => catName.get(id) ?? '?').join(', ')}
            editor={
              <CategoriesEditor
                value={draft?.categoryIds ?? []}
                onChange={(v) => patchDraft({ categoryIds: v })}
                categories={categories}
              />
            }
          />
        );
      },
    }),
    columnHelper.accessor('projectId', {
      header: 'Project',
      cell: ({ row }) => {
        const t = row.original;
        return (
          <EditableCell
            editing={isEditing(t.id, 'projectId')}
            saving={updateTask.isPending}
            onEdit={() => enterEdit(t, 'projectId')}
            onSave={() => saveEdit(t.id)}
            onCancel={cancelEdit}
            display={t.projectId ? (projName.get(t.projectId) ?? '—') : '—'}
            editor={
              <ProjectEditor
                value={draft?.projectId ?? null}
                onChange={(v) => patchDraft({ projectId: v })}
                projects={projects}
              />
            }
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
          <EditableCell
            editing={isEditing(t.id, 'title')}
            saving={updateTask.isPending}
            onEdit={() => enterEdit(t, 'title')}
            onSave={() => saveEdit(t.id)}
            onCancel={cancelEdit}
            display={t.title}
            editor={
              <TitleEditor
                autoFocus
                value={draft?.title ?? ''}
                onChange={(v) => patchDraft({ title: v })}
                onEnter={() => saveEdit(t.id)}
              />
            }
          />
        );
      },
    }),
    columnHelper.accessor('priority', {
      header: 'Priority',
      cell: ({ row }) => {
        const t = row.original;
        return (
          <EditableCell
            editing={isEditing(t.id, 'priority')}
            saving={updateTask.isPending}
            onEdit={() => enterEdit(t, 'priority')}
            onSave={() => saveEdit(t.id)}
            onCancel={cancelEdit}
            display={t.priority}
            editor={
              <PriorityEditor
                value={draft?.priority ?? 0}
                onChange={(v) => patchDraft({ priority: v })}
              />
            }
          />
        );
      },
    }),
    columnHelper.accessor('dueTime', {
      header: 'Due',
      cell: ({ row }) => {
        const t = row.original;
        return (
          <EditableCell
            editing={isEditing(t.id, 'dueTime')}
            saving={updateTask.isPending}
            onEdit={() => enterEdit(t, 'dueTime')}
            onSave={() => saveEdit(t.id)}
            onCancel={cancelEdit}
            display={<DueCell task={t} />}
            editor={
              <DateEditor
                defaultEndOfDay
                value={draft?.dueTime ?? null}
                onChange={(v) => patchDraft({ dueTime: v })}
              />
            }
          />
        );
      },
    }),
    columnHelper.accessor('scheduledAt', {
      header: 'Scheduled',
      cell: ({ row }) => {
        const t = row.original;
        return (
          <EditableCell
            editing={isEditing(t.id, 'scheduledAt')}
            saving={updateTask.isPending}
            onEdit={() => enterEdit(t, 'scheduledAt')}
            onSave={() => saveEdit(t.id)}
            onCancel={cancelEdit}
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
            editor={
              <DateEditor
                value={draft?.scheduledAt ?? null}
                onChange={(v) => patchDraft({ scheduledAt: v })}
              />
            }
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
  ];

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
    data: tasks,
    columns,
    state: { sorting, columnVisibility },
    onSortingChange,
    onColumnVisibilityChange,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  // Editor for a single column in the inline add row (keyed by column id).
  function renderAddCell(colId: string): ReactNode {
    switch (colId) {
      case 'categoryIds':
        return (
          <CategoriesEditor
            value={addDraft.categoryIds ?? []}
            onChange={(v) => patchAdd({ categoryIds: v })}
            categories={categories}
          />
        );
      case 'projectId':
        return (
          <ProjectEditor
            value={addDraft.projectId ?? null}
            onChange={(v) => patchAdd({ projectId: v })}
            projects={projects}
          />
        );
      case 'status':
        return (
          <StatusEditor value={addDraft.status} onChange={(v) => patchAdd({ status: v })} />
        );
      case 'title':
        return (
          <TitleEditor
            autoFocus
            required
            value={addDraft.title}
            onChange={(v) => patchAdd({ title: v })}
            onEnter={saveAdd}
          />
        );
      case 'priority':
        return (
          <PriorityEditor value={addDraft.priority} onChange={(v) => patchAdd({ priority: v })} />
        );
      case 'dueTime':
        return (
          <DateEditor
            defaultEndOfDay
            value={addDraft.dueTime ?? null}
            onChange={(v) => patchAdd({ dueTime: v })}
          />
        );
      case 'scheduledAt':
        return (
          <DateEditor
            value={addDraft.scheduledAt ?? null}
            onChange={(v) => patchAdd({ scheduledAt: v })}
          />
        );
      default:
        return null;
    }
  }

  const visibleColCount = table.getVisibleLeafColumns().length;

  if (isLoading) return <Loader />;
  if (isError) return <Text c="red">Failed to load tasks.</Text>;

  return (
    <Stack gap="xs">
      <Box ref={toolbarRef} className={classes.toolbar}>
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          {tasks.length} tasks
        </Text>
        <Group gap="xs">
          <Button
            size="xs"
            variant="light"
            leftSection={<IconPlus size={14} />}
            onClick={openAdd}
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
              .filter((col) => col.id !== 'actions' && col.id !== 'expander')
              .map((col) => (
                <Menu.Item key={col.id}>
                  <Switch
                    size="xs"
                    label={typeof col.columnDef.header === 'string' ? col.columnDef.header : col.id}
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

      <Table striped highlightOnHover withTableBorder stickyHeader stickyHeaderOffset={toolbarHeight}>
        <Table.Thead>
          {table.getHeaderGroups().map((hg) => (
            <Table.Tr key={hg.id}>
              {hg.headers.map((header) => {
                const sortable = header.column.getCanSort() && header.column.id !== 'actions';
                const sorted = header.column.getIsSorted();
                return (
                  <Table.Th
                    key={header.id}
                    onClick={sortable ? header.column.getToggleSortingHandler() : undefined}
                    style={{ cursor: sortable ? 'pointer' : 'default', userSelect: 'none' }}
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
            <>
              <Table.Tr>
                {table.getVisibleLeafColumns().map((col) => (
                  <Table.Td key={col.id} data-no-row-toggle>
                    {renderAddCell(col.id)}
                  </Table.Td>
                ))}
              </Table.Tr>
              <Table.Tr>
                <Table.Td colSpan={visibleColCount} data-no-row-toggle>
                  <Stack gap="xs">
                    <MarkdownEditor
                      label="Description"
                      value={addDraft.descriptionMd ?? ''}
                      onChange={(v) => patchAdd({ descriptionMd: v })}
                    />
                    <Group justify="flex-end">
                      <Button size="xs" variant="default" onClick={cancelAdd}>
                        Cancel
                      </Button>
                      <Button
                        size="xs"
                        loading={createTask.isPending}
                        disabled={!addDraft.title.trim()}
                        onClick={saveAdd}
                      >
                        Save
                      </Button>
                    </Group>
                  </Stack>
                </Table.Td>
              </Table.Tr>
            </>
          )}
          {table.getRowModel().rows.map((row) => (
            <Fragment key={row.id}>
              <Table.Tr
                className={classes.clickableRow}
                onClick={(e) => {
                  // Toggle expansion unless the click landed on an interactive control.
                  if (
                    (e.target as HTMLElement).closest(
                      'button, a, input, textarea, [data-no-row-toggle]',
                    )
                  ) {
                    return;
                  }
                  toggleExpanded(row.original.id);
                }}
                style={row.original.status === TaskStatus.DONE ? { opacity: 0.5 } : undefined}
              >
                {row.getVisibleCells().map((cell) => (
                  <Table.Td key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </Table.Td>
                ))}
              </Table.Tr>
              {expanded.has(row.original.id) && (
                <Table.Tr>
                  <Table.Td colSpan={row.getVisibleCells().length} bg="var(--mantine-color-default-hover)">
                    {renderDetails(row.original)}
                  </Table.Td>
                </Table.Tr>
              )}
            </Fragment>
          ))}
        </Table.Tbody>
      </Table>
    </Stack>
  );
}
