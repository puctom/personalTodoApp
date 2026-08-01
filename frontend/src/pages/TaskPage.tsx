import { Badge, Button, Group, Loader, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { IconArrowLeft, IconCalendarPlus } from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  TaskStatus,
  useDeleteTask,
  useListCategories,
  useListProjects,
  useUpdateTask,
  type TaskInput,
} from '../api/generated/todoApi';
import { invalidateTasks, useFilteredTasks } from '../api/hooks';
import { StatusControl } from '../components/StatusControl';
import { TaskDescriptionField } from '../components/TaskDescriptionField';
import { TaskFormModal } from '../components/TaskFormModal';
import { TaskLinksSection } from '../components/TaskLinksSection';
import {
  calendarLinkProps,
  formatDateTime,
  formatDateTimeShort,
  taskToInput,
  URGENCY_META,
  urgencyOf,
} from '../lib/task';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text>{children}</Text>
    </div>
  );
}

/** Full-page, shareable view of a single task (route: /tasks/:id). */
export function TaskPage() {
  const { id } = useParams();
  const taskId = Number(id);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading } = useFilteredTasks(null);
  const task = (data ?? []).find((t) => t.id === taskId);
  const categories = useListCategories().data ?? [];
  const projects = useListProjects().data ?? [];

  const { mutateAsync: updateTask } = useUpdateTask();
  const { mutate: deleteTask } = useDeleteTask();
  const [editOpen, setEditOpen] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);

  const back = (
    <Button component={Link} to="/" variant="subtle" leftSection={<IconArrowLeft size={16} />}>
      Back to tasks
    </Button>
  );

  if (isLoading) return <Loader />;
  if (!task) {
    return (
      <Stack>
        <Group>{back}</Group>
        <Text c="dimmed">Task not found (it may have been deleted).</Text>
      </Stack>
    );
  }

  async function patchTask(patch: Partial<TaskInput>) {
    try {
      await updateTask({ id: task!.id, data: { ...taskToInput(task!), ...patch } });
      invalidateTasks(qc);
      notifications.show({ message: 'Task updated' });
    } catch (e) {
      notifications.show({ color: 'red', message: 'Could not save' });
      throw e;
    }
  }

  function confirmDelete() {
    modals.openConfirmModal({
      title: 'Delete task',
      children: <Text size="sm">Delete “{task!.title}”?</Text>,
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: () =>
        deleteTask(
          { id: task!.id },
          {
            onSuccess: () => {
              invalidateTasks(qc);
              notifications.show({ message: 'Task deleted' });
              navigate('/');
            },
          },
        ),
    });
  }

  const catNames = (task.categoryIds ?? [])
    .map((cid) => categories.find((c) => c.id === cid)?.name ?? '?')
    .join(', ');
  const projectName = task.projectId
    ? (projects.find((p) => p.id === task.projectId)?.name ?? '—')
    : '—';
  const dueUrgency = task.dueTime ? URGENCY_META[urgencyOf(task.dueTime)] : null;

  return (
    <Stack>
      <Group>{back}</Group>

      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Group gap="sm" wrap="nowrap">
          <StatusControl task={task} />
          <Title order={2}>{task.title}</Title>
        </Group>
        <Group gap="xs">
          <Button size="xs" variant="light" onClick={() => setEditOpen(true)}>
            Edit
          </Button>
          <Button size="xs" variant="light" onClick={() => setDupOpen(true)}>
            Duplicate
          </Button>
          {task.status !== TaskStatus.DONE && (
            <Button
              size="xs"
              variant="light"
              color="green"
              onClick={() => patchTask({ status: TaskStatus.DONE })}
            >
              Mark done
            </Button>
          )}
          <Button
            size="xs"
            variant="light"
            leftSection={<IconCalendarPlus size={14} />}
            {...calendarLinkProps(task)}
          >
            Add to Calendar
          </Button>
          <Button size="xs" variant="light" color="red" onClick={confirmDelete}>
            Delete
          </Button>
        </Group>
      </Group>

      <Paper withBorder p="md">
        <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="md">
          <Field label="Project">{projectName}</Field>
          <Field label="Categories">{catNames || '—'}</Field>
          <Field label="Priority">{task.priority}</Field>
          <Field label="Due">
            {task.dueTime ? (
              <Group gap="xs" wrap="nowrap">
                <span>{formatDateTimeShort(task.dueTime)}</span>
                {dueUrgency && (
                  <Badge color={dueUrgency.color} variant="light" style={{ textTransform: 'none' }}>
                    {dueUrgency.label}
                  </Badge>
                )}
              </Group>
            ) : (
              '—'
            )}
          </Field>
          <Field label="Scheduled">{formatDateTimeShort(task.scheduledAt)}</Field>
          <Field label="Estimate">
            {task.estimateMinutes != null ? `${task.estimateMinutes} min` : '—'}
          </Field>
          <Field label="Location">{task.location || '—'}</Field>
          <Field label="Created">{formatDateTime(task.createdAt)}</Field>
          <Field label="Updated">{formatDateTime(task.updatedAt)}</Field>
          {task.completedAt && <Field label="Completed">{formatDateTime(task.completedAt)}</Field>}
        </SimpleGrid>
      </Paper>

      <div>
        <Title order={4} mb="xs">
          Description
        </Title>
        <TaskDescriptionField
          value={task.descriptionMd}
          onSave={(md) => patchTask({ descriptionMd: md })}
        />
      </div>

      <TaskLinksSection taskId={task.id} />

      <TaskFormModal opened={editOpen} onClose={() => setEditOpen(false)} task={task} />
      <TaskFormModal opened={dupOpen} onClose={() => setDupOpen(false)} task={task} duplicate />
    </Stack>
  );
}
