import { Button, Group, Paper, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useState } from 'react';
import {
  TaskStatus,
  useCreateTask,
  useListProjects,
  useListTaskTemplates,
  type TaskInput,
  type TaskTemplate,
} from '../api/generated/todoApi';
import { invalidateTasks } from '../api/hooks';

/**
 * One-click capture. The template is unwrapped client-side (due_time = now +
 * offset, defaults applied) into a normal task create — no server quick-add
 * endpoint.
 */
export function QuickAddBar() {
  const qc = useQueryClient();
  const templates = useListTaskTemplates().data ?? [];
  const projects = useListProjects().data ?? [];
  const createTask = useCreateTask();
  const [title, setTitle] = useState('');

  function unwrap(t: TaskTemplate, taskTitle: string): TaskInput {
    // Seed the template's own category plus the chosen project's implied ones (ADR-0011).
    const implied = t.projectId != null ? (projects.find((p) => p.id === t.projectId)?.categoryIds ?? []) : [];
    const categoryIds = new Set<number>(implied);
    if (t.categoryId != null) categoryIds.add(t.categoryId);
    return {
      title: taskTitle,
      status: TaskStatus.TODO,
      priority: t.defaultPriority ?? 1,
      dueTime: t.dueOffsetDays != null ? dayjs().add(t.dueOffsetDays, 'day').toISOString() : null,
      categoryIds: Array.from(categoryIds),
      projectId: t.projectId ?? null,
    };
  }

  async function quickAdd(t: TaskTemplate) {
    const trimmed = title.trim();
    if (!trimmed) return;
    try {
      await createTask.mutateAsync({ data: unwrap(t, trimmed) });
      invalidateTasks(qc);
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
