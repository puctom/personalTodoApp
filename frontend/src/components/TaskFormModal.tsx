import { Button, Group, Modal, NumberInput, Stack, TextInput } from '@mantine/core';
import { DateTimePicker } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getListCategoriesQueryKey,
  getListProjectsQueryKey,
  TaskStatus,
  useCreateCategory,
  useCreateProject,
  useCreateTask,
  useListCategories,
  useListProjects,
  useUpdateTask,
  type Task,
  type TaskInput,
} from '../api/generated/todoApi';
import { invalidateTasks } from '../api/hooks';
import { CreatableEntitySelect } from './CreatableEntitySelect';
import { CreatableMultiSelect } from './CreatableMultiSelect';
import { MarkdownEditor } from './MarkdownEditor';
import { StatusEditor } from './TaskFieldEditors';
import { TaskLinksSection } from './TaskLinksSection';
import { calendarLinkProps, tintInputStyles, URGENCY_META, urgencyOf } from '../lib/task';

interface Props {
  opened: boolean;
  onClose: () => void;
  task?: Task | null;
  /** When true, prefill from {@link task} but create a brand-new task (clone). */
  duplicate?: boolean;
}

export function TaskFormModal({ opened, onClose, task, duplicate = false }: Props) {
  // task drives the prefill; isEdit decides create-vs-update (a clone is a create).
  const isEdit = !!task && !duplicate;
  const qc = useQueryClient();
  const categories = useListCategories().data ?? [];
  const projects = useListProjects().data ?? [];

  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const createCategory = useCreateCategory();
  const createProject = useCreateProject();

  const [title, setTitle] = useState('');
  const [descriptionMd, setDescriptionMd] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState<TaskStatus>(TaskStatus.TODO);
  const [priority, setPriority] = useState<number>(1);
  const [dueTime, setDueTime] = useState<Date | null>(null);
  const [scheduledAt, setScheduledAt] = useState<Date | null>(null);
  const [estimateMinutes, setEstimateMinutes] = useState<number | string>('');
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [projectId, setProjectId] = useState<number | null>(null);

  // Reset the form whenever it opens (for create) or the edited task changes.
  useEffect(() => {
    if (!opened) return;
    setTitle(task?.title ?? '');
    setDescriptionMd(task?.descriptionMd ?? '');
    setLocation(task?.location ?? '');
    setStatus(task?.status ?? TaskStatus.TODO);
    setPriority(task?.priority ?? 1);
    setDueTime(task?.dueTime ? new Date(task.dueTime) : null);
    setScheduledAt(task?.scheduledAt ? new Date(task.scheduledAt) : null);
    setEstimateMinutes(task?.estimateMinutes ?? '');
    setCategoryIds(task?.categoryIds ?? []);
    setProjectId(task?.projectId ?? null);
  }, [opened, task]);

  const saving = createTask.isPending || updateTask.isPending;

  // Deadlines default to end of day: when a day is first picked, set 23:59 instead
  // of midnight. Manual time edits afterwards (dueTime already set) are preserved,
  // and clearing the date saves no time at all.
  function handleDueChange(v: Date | null) {
    if (v && !dueTime) {
      const d = new Date(v);
      d.setHours(23, 59, 0, 0);
      setDueTime(d);
    } else {
      setDueTime(v);
    }
  }

  async function handleCreateCategory(name: string): Promise<number> {
    const created = await createCategory.mutateAsync({ data: { name } });
    qc.invalidateQueries({ queryKey: getListCategoriesQueryKey() });
    return created.id;
  }

  async function handleCreateProject(name: string): Promise<number> {
    const created = await createProject.mutateAsync({ data: { name } });
    qc.invalidateQueries({ queryKey: getListProjectsQueryKey() });
    return created.id;
  }

  // ADR-0011: a project's implied categories are seeded as defaults only when
  // creating a task (not on edit). They merge into the current set and stay removable.
  function handleProjectChange(id: number | null) {
    setProjectId(id);
    if (!task && id != null) {
      const implied = projects.find((p) => p.id === id)?.categoryIds ?? [];
      if (implied.length) {
        setCategoryIds((prev) => Array.from(new Set([...prev, ...implied])));
      }
    }
  }

  async function handleSubmit() {
    const input: TaskInput = {
      title: title.trim(),
      descriptionMd,
      location: location.trim() || null,
      status,
      priority,
      dueTime: dueTime ? dueTime.toISOString() : null,
      scheduledAt: scheduledAt ? scheduledAt.toISOString() : null,
      estimateMinutes: estimateMinutes === '' ? null : Number(estimateMinutes),
      categoryIds,
      projectId,
    };
    try {
      if (isEdit) {
        await updateTask.mutateAsync({ id: task!.id, data: input });
      } else {
        await createTask.mutateAsync({ data: input });
      }
      invalidateTasks(qc);
      notifications.show({ message: isEdit ? 'Task updated' : 'Task created' });
      onClose();
    } catch {
      notifications.show({ color: 'red', message: 'Could not save task' });
    }
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={isEdit ? 'Edit task' : duplicate ? 'Duplicate task' : 'New task'}
      size="lg"
    >
      <Stack>
        <TextInput
          label="Title"
          required
          value={title}
          onChange={(e) => setTitle(e.currentTarget.value)}
        />
        <Group grow>
          <StatusEditor label="Status" size="sm" value={status} onChange={setStatus} />
          <NumberInput
            label="Priority"
            value={priority}
            onChange={(v) => setPriority(typeof v === 'number' ? v : 1)}
            min={0}
            max={3}
            clampBehavior="strict"
          />
        </Group>
        <Group grow>
          <DateTimePicker
            label="Due"
            clearable
            highlightToday={true}
            value={dueTime}
            onChange={handleDueChange}
            placeholder="No deadline"
            styles={
              dueTime
                ? tintInputStyles(URGENCY_META[urgencyOf(dueTime.toISOString())].color)
                : undefined
            }
          />
          <DateTimePicker
            label="Scheduled"
            clearable
            highlightToday={true}
            value={scheduledAt}
            onChange={setScheduledAt}
            placeholder="Not scheduled"
          />
          <NumberInput
            label="Estimate (min)"
            value={estimateMinutes}
            onChange={setEstimateMinutes}
            min={1}
            placeholder="—"
          />
        </Group>
        <Group grow align="flex-start">
          <CreatableMultiSelect
            label="Categories"
            options={categories}
            value={categoryIds}
            onChange={setCategoryIds}
            onCreate={handleCreateCategory}
          />
          <CreatableEntitySelect
            label="Project"
            options={projects}
            value={projectId}
            onChange={handleProjectChange}
            onCreate={handleCreateProject}
          />
        </Group>
        <TextInput
          label="Location"
          value={location}
          onChange={(e) => setLocation(e.currentTarget.value)}
        />
        <MarkdownEditor label="Description" value={descriptionMd} onChange={setDescriptionMd} />
        {isEdit && <TaskLinksSection taskId={task!.id} />}
        <Group justify="space-between">
          <Group gap="xs">
            <Button
              variant="subtle"
              disabled={!title.trim()}
              {...calendarLinkProps({
                title: title.trim(),
                descriptionMd,
                location: location.trim() || null,
                dueTime: dueTime ? dueTime.toISOString() : null,
                scheduledAt: scheduledAt ? scheduledAt.toISOString() : null,
                estimateMinutes: estimateMinutes === '' ? null : Number(estimateMinutes),
              })}
            >
              Add to Google Calendar
            </Button>
            {isEdit && (
              <Button
                variant="subtle"
                color="gray"
                component={Link}
                to={`/tasks/${task!.id}`}
                onClick={onClose}
              >
                Go to task page
              </Button>
            )}
          </Group>
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} loading={saving} disabled={!title.trim()}>
              {isEdit ? 'Save' : 'Create'}
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}
