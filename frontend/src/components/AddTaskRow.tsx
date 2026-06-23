import { Button, Group, Stack, Table, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useState, type ReactNode } from 'react';
import {
  TaskStatus,
  useCreateTask,
  useListTaskTemplates,
  type Category,
  type Project,
  type TaskInput,
  type TaskTemplate,
} from '../api/generated/todoApi';
import { invalidateTasks } from '../api/hooks';
import { MarkdownEditor } from './MarkdownEditor';
import {
  CategoriesEditor,
  DateEditor,
  PriorityEditor,
  ProjectEditor,
  StatusEditor,
  TitleEditor,
} from './TaskFieldEditors';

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
 * Inline "new task" row pinned at the top of the table body. It owns its own
 * draft state, so typing here never re-renders the surrounding table.
 */
export function AddTaskRow({
  columnIds,
  colSpan,
  categories,
  projects,
  onClose,
}: {
  columnIds: string[];
  colSpan: number;
  categories: Category[];
  projects: Project[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const createTask = useCreateTask();
  const templates = useListTaskTemplates().data ?? [];
  const [draft, setDraft] = useState<TaskInput>(blankTaskInput);
  const patch = (p: Partial<TaskInput>) => setDraft((d) => ({ ...d, ...p }));

  // Stamp a preset's fields onto the draft, keeping the typed title/description.
  // Only fields the template actually defines are overwritten.
  function applyPreset(t: TaskTemplate) {
    const next: Partial<TaskInput> = {};
    if (t.defaultPriority != null) next.priority = t.defaultPriority;
    if (t.dueOffsetDays != null) next.dueTime = dayjs().add(t.dueOffsetDays, 'day').toISOString();
    if (t.projectId != null) next.projectId = t.projectId;
    // Template's own category plus the project's implied ones (ADR-0011).
    const implied =
      t.projectId != null ? (projects.find((p) => p.id === t.projectId)?.categoryIds ?? []) : [];
    const cats = new Set<number>(implied);
    if (t.categoryId != null) cats.add(t.categoryId);
    if (cats.size > 0) next.categoryIds = Array.from(cats);
    patch(next);
  }

  function save() {
    const title = draft.title.trim();
    if (!title) return;
    createTask.mutate(
      { data: { ...draft, title } },
      {
        onSuccess: () => {
          invalidateTasks(qc);
          notifications.show({ message: 'Task created' });
          onClose();
        },
        onError: () => notifications.show({ color: 'red', message: 'Could not create task' }),
      },
    );
  }

  // Editor for a single column in the add row (keyed by column id).
  function renderCell(colId: string): ReactNode {
    switch (colId) {
      case 'categoryIds':
        return (
          <CategoriesEditor
            value={draft.categoryIds ?? []}
            onChange={(v) => patch({ categoryIds: v })}
            categories={categories}
          />
        );
      case 'projectId':
        return (
          <ProjectEditor
            value={draft.projectId ?? null}
            onChange={(v) => patch({ projectId: v })}
            projects={projects}
          />
        );
      case 'status':
        return <StatusEditor value={draft.status} onChange={(v) => patch({ status: v })} />;
      case 'title':
        return (
          <TitleEditor
            autoFocus
            required
            value={draft.title}
            onChange={(v) => patch({ title: v })}
            onEnter={save}
          />
        );
      case 'priority':
        return <PriorityEditor value={draft.priority} onChange={(v) => patch({ priority: v })} />;
      case 'dueTime':
        return (
          <DateEditor
            defaultEndOfDay
            urgency
            value={draft.dueTime ?? null}
            onChange={(v) => patch({ dueTime: v })}
          />
        );
      case 'scheduledAt':
        return (
          <DateEditor
            value={draft.scheduledAt ?? null}
            onChange={(v) => patch({ scheduledAt: v })}
          />
        );
      default:
        return null;
    }
  }

  return (
    <>
      <Table.Tr>
        {columnIds.map((id) => (
          <Table.Td key={id} data-no-row-toggle>
            {renderCell(id)}
          </Table.Td>
        ))}
      </Table.Tr>
      <Table.Tr>
        <Table.Td colSpan={colSpan} data-no-row-toggle>
          <Stack gap="xs">
            {templates.length > 0 && (
              <Group gap="xs">
                <Text size="xs" c="dimmed">
                  Fill from preset:
                </Text>
                {templates.map((t) => (
                  <Button key={t.id} size="xs" variant="light" onClick={() => applyPreset(t)}>
                    {t.label}
                  </Button>
                ))}
              </Group>
            )}
            <MarkdownEditor
              label="Description"
              value={draft.descriptionMd ?? ''}
              onChange={(v) => patch({ descriptionMd: v })}
            />
            <Group justify="flex-end">
              <Button size="xs" variant="default" onClick={onClose}>
                Cancel
              </Button>
              <Button
                size="xs"
                loading={createTask.isPending}
                disabled={!draft.title.trim()}
                onClick={save}
              >
                Save
              </Button>
            </Group>
          </Stack>
        </Table.Td>
      </Table.Tr>
    </>
  );
}
