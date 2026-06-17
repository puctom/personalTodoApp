import {
  ActionIcon,
  Badge,
  Group,
  Loader,
  Menu,
  Stack,
  Switch,
  Table,
  Text,
  Tooltip,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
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
  useDeleteTask,
  useListCategories,
  useListProjects,
  useUpdateTask,
  type Task,
} from '../api/generated/todoApi';
import type { FilterAst } from '../lib/filterAst';
import { StatusControl } from './StatusControl';
import {
  formatDateTimeShort,
  googleCalendarUrl,
  taskToInput,
  URGENCY_META,
  urgencyOf,
  type ViewLayout,
} from '../lib/task';

const columnHelper = createColumnHelper<Task>();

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

interface Props {
  filter: FilterAst | null;
  layout: ViewLayout;
  onLayoutChange: (layout: ViewLayout) => void;
  onEdit: (task: Task) => void;
}

export function TaskTable({ filter, layout, onLayoutChange, onEdit }: Props) {
  const qc = useQueryClient();
  const { data, isLoading, isError } = useFilteredTasks(filter);
  const tasks = data ?? [];
  const categories = useListCategories().data ?? [];
  const projects = useListProjects().data ?? [];
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const projName = new Map(projects.map((p) => [p.id, p.name]));

  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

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

  const columns = [
    columnHelper.accessor('categoryIds', {
      header: 'Categories',
      enableSorting: false,
      cell: (c) => {
        const ids = c.getValue() ?? [];
        if (ids.length === 0) return '—';
        return (
          <Group gap={4}>
            {ids.map((id) => (
              <Badge key={id} variant="light" color="gray">
                {catName.get(id) ?? '?'}
              </Badge>
            ))}
          </Group>
        );
      },
    }),
    columnHelper.accessor('projectId', {
      header: 'Project',
      cell: (c) => (c.getValue() ? (projName.get(c.getValue()!) ?? '—') : '—'),
    }),
    columnHelper.accessor('status', {
      header: 'Status',
      cell: ({ row }) => <StatusControl task={row.original} />,
    }),
    columnHelper.accessor('title', { header: 'Title' }),
    columnHelper.accessor('priority', { header: 'Priority' }),
    columnHelper.accessor('dueTime', {
      header: 'Due',
      cell: ({ row }) => <DueCell task={row.original} />,
    }),
    columnHelper.accessor('scheduledAt', {
      header: 'Scheduled',
      cell: (c) => formatDateTimeShort(c.getValue()),
    }),
    columnHelper.display({
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <Menu position="bottom-end" withinPortal>
          <Menu.Target>
            <ActionIcon variant="subtle" aria-label="Actions">
              ⋯
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item onClick={() => onEdit(row.original)}>Edit</Menu.Item>
            {row.original.status !== TaskStatus.DONE && (
              <Menu.Item onClick={() => markDone(row.original)}>Mark done</Menu.Item>
            )}
            <Menu.Item
              component="a"
              href={googleCalendarUrl(row.original)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Add to Google Calendar
            </Menu.Item>
            <Menu.Item color="red" onClick={() => confirmDelete(row.original)}>
              Delete
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      ),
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

  if (isLoading) return <Loader />;
  if (isError) return <Text c="red">Failed to load tasks.</Text>;

  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          {tasks.length} tasks
        </Text>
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
                    label={typeof col.columnDef.header === 'string' ? col.columnDef.header : col.id}
                    checked={col.getIsVisible()}
                    onChange={col.getToggleVisibilityHandler()}
                  />
                </Menu.Item>
              ))}
          </Menu.Dropdown>
        </Menu>
      </Group>

      <Table striped highlightOnHover withTableBorder>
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
          {table.getRowModel().rows.map((row) => (
            <Table.Tr
              key={row.id}
              style={row.original.status === TaskStatus.DONE ? { opacity: 0.5 } : undefined}
            >
              {row.getVisibleCells().map((cell) => (
                <Table.Td key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Stack>
  );
}
