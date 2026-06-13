import { Button, Group, Modal, NumberInput, Stack, Table, Text, TextInput } from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  getListTaskTemplatesQueryKey,
  useCreateTaskTemplate,
  useDeleteTaskTemplate,
  useListTaskTemplates,
  useUpdateTaskTemplate,
  type TaskTemplate,
  type TaskTemplateInput,
} from '../api/generated/todoApi';

interface Props {
  opened: boolean;
  onClose: () => void;
}

interface FormState {
  label: string;
  dueOffsetDays: number | string;
  defaultPriority: number | string;
  position: number;
}

const EMPTY: FormState = { label: '', dueOffsetDays: '', defaultPriority: '', position: 0 };

export function TemplatesModal({ opened, onClose }: Props) {
  const qc = useQueryClient();
  const templates = useListTaskTemplates().data ?? [];
  const createT = useCreateTaskTemplate();
  const updateT = useUpdateTaskTemplate();
  const deleteT = useDeleteTaskTemplate();

  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);

  const invalidate = () => qc.invalidateQueries({ queryKey: getListTaskTemplatesQueryKey() });
  const reset = () => {
    setEditingId(null);
    setForm(EMPTY);
  };

  function startEdit(t: TaskTemplate) {
    setEditingId(t.id);
    setForm({
      label: t.label,
      dueOffsetDays: t.dueOffsetDays ?? '',
      defaultPriority: t.defaultPriority ?? '',
      position: t.position,
    });
  }

  async function save() {
    const input: TaskTemplateInput = {
      label: form.label.trim(),
      dueOffsetDays: form.dueOffsetDays === '' ? null : Number(form.dueOffsetDays),
      defaultPriority: form.defaultPriority === '' ? null : Number(form.defaultPriority),
      position: typeof form.position === 'number' ? form.position : 0,
    };
    try {
      if (editingId) {
        await updateT.mutateAsync({ id: editingId, data: input });
      } else {
        await createT.mutateAsync({ data: input });
      }
      invalidate();
      reset();
      notifications.show({ message: 'Preset saved' });
    } catch {
      notifications.show({ color: 'red', message: 'Could not save preset (duplicate label?)' });
    }
  }

  function remove(t: TaskTemplate) {
    modals.openConfirmModal({
      title: 'Delete preset',
      children: <Text size="sm">Delete “{t.label}”?</Text>,
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: () =>
        deleteT.mutate(
          { id: t.id },
          { onSuccess: () => { invalidate(); notifications.show({ message: 'Preset deleted' }); } },
        ),
    });
  }

  return (
    <Modal
      opened={opened}
      onClose={() => { reset(); onClose(); }}
      title="Quick-add presets"
      size="lg"
    >
      <Stack>
        <Table>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Label</Table.Th>
              <Table.Th>Due +days</Table.Th>
              <Table.Th>Priority</Table.Th>
              <Table.Th>Pos</Table.Th>
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {templates.map((t) => (
              <Table.Tr key={t.id}>
                <Table.Td>{t.label}</Table.Td>
                <Table.Td>{t.dueOffsetDays ?? '—'}</Table.Td>
                <Table.Td>{t.defaultPriority ?? '—'}</Table.Td>
                <Table.Td>{t.position}</Table.Td>
                <Table.Td>
                  <Group gap="xs" justify="flex-end">
                    <Button size="compact-xs" variant="subtle" onClick={() => startEdit(t)}>
                      Edit
                    </Button>
                    <Button size="compact-xs" variant="subtle" color="red" onClick={() => remove(t)}>
                      Delete
                    </Button>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>

        <Text fw={600} size="sm">{editingId ? 'Edit preset' : 'New preset'}</Text>
        <Group grow align="flex-end">
          <TextInput
            label="Label"
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.currentTarget.value })}
          />
          <NumberInput
            label="Due +days"
            value={form.dueOffsetDays}
            onChange={(v) => setForm({ ...form, dueOffsetDays: v })}
            min={0}
            placeholder="none"
          />
          <NumberInput
            label="Priority"
            value={form.defaultPriority}
            onChange={(v) => setForm({ ...form, defaultPriority: v })}
            min={0}
            max={3}
            placeholder="none"
          />
          <NumberInput
            label="Position"
            value={form.position}
            onChange={(v) => setForm({ ...form, position: typeof v === 'number' ? v : 0 })}
            min={0}
          />
        </Group>
        <Group justify="flex-end">
          {editingId && (
            <Button variant="default" onClick={reset}>
              Cancel edit
            </Button>
          )}
          <Button
            onClick={save}
            disabled={!form.label.trim()}
            loading={createT.isPending || updateT.isPending}
          >
            {editingId ? 'Save' : 'Add preset'}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
