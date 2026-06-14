import { ActionIcon, Badge, Group, Select, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListTaskLinksQueryKey,
  useCreateTaskLink,
  useDeleteTaskLink,
  useListTaskLinks,
  useListTasks,
} from '../api/generated/todoApi';

/**
 * "Related tasks" editor for an existing task: lists symmetric links and lets the
 * user add/remove them. Linking needs a persisted id, so this is only shown when
 * editing (not while creating).
 */
export function TaskLinksSection({ taskId }: { taskId: number }) {
  const qc = useQueryClient();
  const links = useListTaskLinks(taskId);
  const allTasks = useListTasks();
  const createLink = useCreateTaskLink();
  const deleteLink = useDeleteTaskLink();

  const linked = links.data ?? [];
  const linkedIds = new Set(linked.map((t) => t.id));
  const busy = createLink.isPending || deleteLink.isPending;

  const options = (allTasks.data ?? [])
    .filter((t) => t.id !== taskId && !linkedIds.has(t.id))
    .map((t) => ({ value: String(t.id), label: t.title }));

  function refresh() {
    qc.invalidateQueries({ queryKey: getListTaskLinksQueryKey(taskId) });
  }

  async function add(value: string | null) {
    if (!value) return;
    try {
      await createLink.mutateAsync({ id: taskId, data: { otherTaskId: Number(value) } });
      refresh();
    } catch {
      notifications.show({ color: 'red', message: 'Could not link task' });
    }
  }

  async function remove(otherId: number) {
    try {
      await deleteLink.mutateAsync({ id: taskId, otherId });
      refresh();
    } catch {
      notifications.show({ color: 'red', message: 'Could not remove link' });
    }
  }

  return (
    <Stack gap="xs">
      <Text size="sm" fw={500}>
        Related tasks
      </Text>
      {linked.length === 0 && (
        <Text size="xs" c="dimmed">
          No linked tasks.
        </Text>
      )}
      {linked.map((t) => (
        <Group key={t.id} justify="space-between" wrap="nowrap">
          <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
            <Badge size="xs" variant="light">
              {t.status}
            </Badge>
            <Text size="sm" lineClamp={1}>
              {t.title}
            </Text>
          </Group>
          <ActionIcon
            variant="subtle"
            color="red"
            aria-label="Remove link"
            disabled={busy}
            onClick={() => remove(t.id)}
          >
            ×
          </ActionIcon>
        </Group>
      ))}
      <Select
        placeholder="Link another task…"
        searchable
        clearable
        nothingFoundMessage="No matching tasks"
        data={options}
        value={null}
        disabled={busy}
        onChange={add}
      />
    </Stack>
  );
}
