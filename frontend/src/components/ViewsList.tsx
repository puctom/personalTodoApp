import { ActionIcon, Badge, Button, Group, Paper, Stack, Switch, Text, TextInput } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { IconCheck, IconChevronDown, IconChevronUp, IconPencil, IconX } from '@tabler/icons-react';
import { useState } from 'react';
import {
  getListSavedViewsQueryKey,
  useDeleteSavedView,
  useListSavedViews,
  useUpdateSavedView,
  type SavedView,
} from '../api/generated/todoApi';

interface Props {
  onLoad: (view: SavedView) => void;
}

export function ViewsList({ onLoad }: Props) {
  const qc = useQueryClient();
  const views = useListSavedViews().data ?? [];
  const updateView = useUpdateSavedView();
  const deleteView = useDeleteSavedView();
  const invalidate = () => qc.invalidateQueries({ queryKey: getListSavedViewsQueryKey() });

  const [renameId, setRenameId] = useState<number | null>(null);
  const [draftName, setDraftName] = useState('');

  function startRename(v: SavedView) {
    setRenameId(v.id);
    setDraftName(v.name);
  }
  function saveRename(v: SavedView) {
    const name = draftName.trim();
    if (!name) return;
    updateView.mutate(
      {
        id: v.id,
        data: {
          name,
          filter: v.filter,
          layout: v.layout,
          onHomepage: v.onHomepage,
          position: v.position,
        },
      },
      {
        onSuccess: () => {
          invalidate();
          setRenameId(null);
          notifications.show({ message: 'View renamed' });
        },
        onError: () => notifications.show({ color: 'red', message: 'Could not rename (duplicate?)' }),
      },
    );
  }

  function toggleHome(v: SavedView) {
    updateView.mutate(
      {
        id: v.id,
        data: {
          name: v.name,
          filter: v.filter,
          layout: v.layout,
          onHomepage: !v.onHomepage,
          position: v.position,
        },
      },
      { onSuccess: invalidate },
    );
  }

  // Reorder by swapping a row with its neighbour, then persisting the new
  // positions (only rows whose position actually changed are PATCHed).
  async function move(index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= views.length) return;
    const next = [...views];
    [next[index], next[j]] = [next[j], next[index]];
    try {
      await Promise.all(
        next
          .map((v, i) =>
            v.position === i
              ? null
              : updateView.mutateAsync({
                  id: v.id,
                  data: {
                    name: v.name,
                    filter: v.filter,
                    layout: v.layout,
                    onHomepage: v.onHomepage,
                    position: i,
                  },
                }),
          )
          .filter((p): p is Promise<SavedView> => p !== null),
      );
      invalidate();
    } catch {
      notifications.show({ color: 'red', message: 'Could not reorder views' });
    }
  }

  function remove(v: SavedView) {
    modals.openConfirmModal({
      title: 'Delete view',
      children: <Text size="sm">Delete “{v.name}”?</Text>,
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: () =>
        deleteView.mutate(
          { id: v.id },
          { onSuccess: () => { invalidate(); notifications.show({ message: 'View deleted' }); } },
        ),
    });
  }

  if (!views.length) return <Text c="dimmed" size="sm">No saved views yet.</Text>;

  return (
    <Stack gap="xs">
      {views.map((v, index) => (
        <Paper key={v.id} withBorder p="xs">
          <Group justify="space-between" wrap="nowrap">
            {renameId === v.id ? (
              <Group gap="xs">
                <TextInput
                  size="xs"
                  autoFocus
                  value={draftName}
                  onChange={(e) => setDraftName(e.currentTarget.value)}
                  onKeyDown={(e) => e.key === 'Enter' && saveRename(v)}
                />
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="green"
                  aria-label="Save name"
                  onClick={() => saveRename(v)}
                >
                  <IconCheck size={16} />
                </ActionIcon>
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="gray"
                  aria-label="Cancel rename"
                  onClick={() => setRenameId(null)}
                >
                  <IconX size={16} />
                </ActionIcon>
              </Group>
            ) : (
              <Group gap="xs">
                <Text fw={500}>{v.name}</Text>
                {v.onHomepage && (
                  <Badge size="sm" variant="light">
                    Home
                  </Badge>
                )}
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color="gray"
                  aria-label="Rename view"
                  onClick={() => startRename(v)}
                >
                  <IconPencil size={14} />
                </ActionIcon>
              </Group>
            )}
            <Group gap="xs" wrap="nowrap">
              <ActionIcon
                size="sm"
                variant="subtle"
                color="gray"
                aria-label="Move up"
                disabled={index === 0 || updateView.isPending}
                onClick={() => move(index, -1)}
              >
                <IconChevronUp size={16} />
              </ActionIcon>
              <ActionIcon
                size="sm"
                variant="subtle"
                color="gray"
                aria-label="Move down"
                disabled={index === views.length - 1 || updateView.isPending}
                onClick={() => move(index, 1)}
              >
                <IconChevronDown size={16} />
              </ActionIcon>
              <Button size="compact-xs" variant="light" onClick={() => onLoad(v)}>
                Load
              </Button>
              <Switch
                size="xs"
                label="Home"
                checked={v.onHomepage}
                onChange={() => toggleHome(v)}
              />
              <Button size="compact-xs" variant="subtle" color="red" onClick={() => remove(v)}>
                Delete
              </Button>
            </Group>
          </Group>
        </Paper>
      ))}
    </Stack>
  );
}
