import { Button, Group, Stack, Table } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import {
  TaskStatus,
  useCreateTask,
  type Category,
  type Project,
  type TaskInput,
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
  const [draft, setDraft] = useState<TaskInput>(blankTaskInput);
  const patch = (p: Partial<TaskInput>) => setDraft((d) => ({ ...d, ...p }));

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
