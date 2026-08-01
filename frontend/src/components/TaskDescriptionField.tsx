import { ActionIcon, Button, Group, Stack, Text, Tooltip } from '@mantine/core';
import { IconPencil } from '@tabler/icons-react';
import { useState } from 'react';
import { MarkdownEditor } from './MarkdownEditor';
import { MarkdownView } from './MarkdownView';

/**
 * Description shown in an expanded row, editable in place. An always-visible
 * pencil swaps the rendered Markdown for an editor with save/cancel. Owns its
 * own draft so editing never re-renders the surrounding table.
 */
export function TaskDescriptionField({
  value,
  onSave,
}: {
  value: string;
  onSave: (md: string) => Promise<unknown> | void;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(value);

  async function save() {
    setBusy(true);
    try {
      await onSave(draft);
      setEditing(false);
    } catch {
      // Keep editing so the user can retry; onSave surfaces the error toast.
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <Stack gap="xs">
        <MarkdownEditor label="Description" value={draft} onChange={setDraft} />
        <Group gap="xs" justify="flex-end">
          <Button size="xs" variant="default" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <Button size="xs" loading={busy} onClick={save}>
            Save
          </Button>
        </Group>
      </Stack>
    );
  }

  return (
    <Group gap="xs" align="flex-start" wrap="nowrap">
      <div style={{ flex: 1, minWidth: 0 }}>
        {value.trim() ? (
          <MarkdownView>{value}</MarkdownView>
        ) : (
          <Text c="dimmed" size="sm">
            No description.
          </Text>
        )}
      </div>
      <Tooltip label="Edit description" withArrow>
        <ActionIcon
          size="sm"
          variant="subtle"
          color="gray"
          aria-label="Edit description"
          onClick={() => {
            setDraft(value);
            setEditing(true);
          }}
        >
          <IconPencil size={14} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
