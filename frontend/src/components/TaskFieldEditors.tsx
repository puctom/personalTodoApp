import { Group, MultiSelect, NumberInput, Select, TextInput } from '@mantine/core';
import { DateTimePicker } from '@mantine/dates';
import { TaskStatus, type Category, type Project } from '../api/generated/todoApi';
import { STATUS_META, STATUS_ORDER } from '../lib/status';
import { tintInputStyles, URGENCY_META, urgencyOf } from '../lib/task';

/**
 * Small, controlled field editors shared by the table's inline cell-edit and the
 * inline add row, so the input config (priority bounds, date <-> ISO, option
 * mapping) lives in one place.
 */

export function TitleEditor({
  value,
  onChange,
  onEnter,
  autoFocus,
  required,
}: {
  value: string;
  onChange: (v: string) => void;
  onEnter?: () => void;
  autoFocus?: boolean;
  required?: boolean;
}) {
  return (
    <TextInput
      size="xs"
      autoFocus={autoFocus}
      required={required}
      // No cell label to carry an asterisk, so the placeholder signals required.
      placeholder={required ? 'Title (required)' : 'Title'}
      value={value}
      onChange={(e) => onChange(e.currentTarget.value)}
      onKeyDown={onEnter ? (e) => e.key === 'Enter' && onEnter() : undefined}
    />
  );
}

export function PriorityEditor({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <NumberInput
      size="xs"
      w={70}
      min={0}
      max={3}
      clampBehavior="strict"
      value={value}
      onChange={(v) => onChange(typeof v === 'number' ? v : 0)}
    />
  );
}

export function DateEditor({
  value,
  onChange,
  defaultEndOfDay,
  urgency,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  /** When a date is first picked (no prior value), default the time to 23:59. */
  defaultEndOfDay?: boolean;
  /** Tint the input by the value's urgency (matches the table's due column). */
  urgency?: boolean;
}) {
  const styles = urgency && value ? tintInputStyles(URGENCY_META[urgencyOf(value)].color) : undefined;
  return (
    <DateTimePicker
      size="xs"
      clearable
      styles={styles}
      value={value ? new Date(value) : null}
      onChange={(d) => {
        if (!d) {
          onChange(null);
          return;
        }
        const date = new Date(d);
        if (defaultEndOfDay && !value) date.setHours(23, 59, 0, 0);
        onChange(date.toISOString());
      }}
    />
  );
}

export function CategoriesEditor({
  value,
  onChange,
  categories,
}: {
  value: number[];
  onChange: (v: number[]) => void;
  categories: Category[];
}) {
  return (
    <MultiSelect
      size="xs"
      searchable
      placeholder="Categories"
      data={categories.map((c) => ({ value: String(c.id), label: c.name }))}
      value={value.map(String)}
      onChange={(v) => onChange(v.map(Number))}
    />
  );
}

export function ProjectEditor({
  value,
  onChange,
  projects,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  projects: Project[];
}) {
  return (
    <Select
      size="xs"
      clearable
      searchable
      placeholder="Project"
      data={projects.map((p) => ({ value: String(p.id), label: p.name }))}
      value={value != null ? String(value) : null}
      onChange={(v) => onChange(v ? Number(v) : null)}
    />
  );
}

/** The status's coloured table icon, for use in the picker value + options. */
function StatusIcon({ status, size = 16 }: { status: TaskStatus; size?: number }) {
  const { Icon, color } = STATUS_META[status];
  return <Icon size={size} color={`var(--mantine-color-${color}-6)`} />;
}

export function StatusEditor({
  value,
  onChange,
  label,
  size = 'xs',
}: {
  value: TaskStatus;
  onChange: (v: TaskStatus) => void;
  label?: string;
  size?: string;
}) {
  return (
    <Select
      size={size}
      label={label}
      allowDeselect={false}
      leftSection={<StatusIcon status={value} />}
      data={STATUS_ORDER.map((s) => ({ value: s, label: STATUS_META[s].label }))}
      value={value}
      onChange={(v) => v && onChange(v as TaskStatus)}
      renderOption={({ option }) => (
        <Group gap="xs" wrap="nowrap">
          <StatusIcon status={option.value as TaskStatus} />
          {STATUS_META[option.value as TaskStatus].label}
        </Group>
      )}
    />
  );
}
