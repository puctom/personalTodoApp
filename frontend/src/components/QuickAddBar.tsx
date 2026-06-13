import { Button, Group, Paper, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useState } from 'react';
import {
  getListTasksQueryKey,
  TaskStatus,
  useCreateTask,
  useListTaskTemplates,
  type TaskInput,
  type TaskTemplate,
} from '../api/generated/todoApi';

/**
 * One-click capture. The template is unwrapped client-side (due_time = now +
 * offset, defaults applied) into a normal task create — no server quick-add
 * endpoint.
 */
export function QuickAddBar() {
  const qc = useQueryClient();
  const templates = useListTaskTemplates().data ?? [];
  const createTask = useCreateTask();
  const [title, setTitle] = useState('');

  function unwrap(t: TaskTemplate, taskTitle: string): TaskInput {
    return {
      title: taskTitle,
      status: TaskStatus.INBOX,
      priority: t.defaultPriority ?? 1,
      dueTime: t.dueOffsetDays != null ? dayjs().add(t.dueOffsetDays, 'day').toISOString() : null,
      categoryId: t.categoryId ?? null,
      projectId: t.projectId ?? null,
    };
  }

  async function quickAdd(t: TaskTemplate) {
    const trimmed = title.trim();
    if (!trimmed) return;
    try {
      await createTask.mutateAsync({ data: unwrap(t, trimmed) });
      qc.invalidateQueries({ queryKey: getListTasksQueryKey() });
      setTitle('');
      notifications.show({ message: `Added “${trimmed}”` });
    } catch {
      notifications.show({ color: 'red', message: 'Could not add task' });
    }
  }

  return (
    <Paper withBorder p="sm">
      <Group>
        <TextInput
          style={{ flex: 1 }}
          placeholder="Quick add a task…"
          value={title}
          onChange={(e) => setTitle(e.currentTarget.value)}
        />
        {templates.map((t) => (
          <Button key={t.id} variant="light" disabled={!title.trim()} onClick={() => quickAdd(t)}>
            {t.label}
          </Button>
        ))}
      </Group>
    </Paper>
  );
}
