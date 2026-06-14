import { Badge, Button, Group, Paper, Stack, Switch, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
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
      {views.map((v) => (
        <Paper key={v.id} withBorder p="xs">
          <Group justify="space-between">
            <Group gap="xs">
              <Text fw={500}>{v.name}</Text>
              {v.onHomepage && <Badge size="sm" variant="light">Home</Badge>}
            </Group>
            <Group gap="xs">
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
