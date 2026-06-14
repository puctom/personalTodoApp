import { Button, Group, Modal, Stack, Switch, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  getListSavedViewsQueryKey,
  useCreateSavedView,
  type SavedViewInputFilter,
  type SavedViewInputLayout,
} from '../api/generated/todoApi';
import type { FilterAst } from '../lib/filterAst';
import type { ViewLayout } from '../lib/task';

interface Props {
  opened: boolean;
  onClose: () => void;
  filter: FilterAst | null;
  layout: ViewLayout;
}

export function SaveViewModal({ opened, onClose, filter, layout }: Props) {
  const qc = useQueryClient();
  const createView = useCreateSavedView();
  const [name, setName] = useState('');
  const [onHomepage, setOnHomepage] = useState(false);

  async function save() {
    try {
      await createView.mutateAsync({
        data: {
          name: name.trim(),
          filter: (filter ?? null) as unknown as SavedViewInputFilter,
          layout: layout as unknown as SavedViewInputLayout,
          onHomepage,
          position: 0,
        },
      });
      qc.invalidateQueries({ queryKey: getListSavedViewsQueryKey() });
      notifications.show({ message: 'View saved' });
      setName('');
      setOnHomepage(false);
      onClose();
    } catch {
      notifications.show({ color: 'red', message: 'Could not save view (duplicate name?)' });
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Save view" size="md">
      <Stack>
        <TextInput
          label="Name"
          required
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
        />
        <Switch
          label="Show on homepage"
          checked={onHomepage}
          onChange={(e) => setOnHomepage(e.currentTarget.checked)}
        />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!name.trim()} loading={createView.isPending}>
            Save
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
