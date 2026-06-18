import { ActionIcon, Button, Group, MultiSelect, NumberInput, Paper, Select, Stack, TextInput } from '@mantine/core';
import { DateTimePicker } from '@mantine/dates';
import { useListCategories, useListProjects } from '../api/generated/todoApi';
import {
  arityOf,
  CMP_LABELS,
  fieldMeta,
  FIELDS,
  STATUSES,
  type BuilderCond,
  type CmpKey,
} from '../lib/filterAst';

interface Props {
  conds: BuilderCond[];
  onChange: (conds: BuilderCond[]) => void;
}

function newCond(): BuilderCond {
  const f = FIELDS[0];
  return { uid: crypto.randomUUID(), field: f.key, cmp: f.cmps[0], value: null };
}

export function FilterPanel({ conds, onChange }: Props) {
  const categories = useListCategories().data ?? [];
  const projects = useListProjects().data ?? [];

  const update = (uid: string, patch: Partial<BuilderCond>) =>
    onChange(conds.map((c) => (c.uid === uid ? { ...c, ...patch } : c)));

  function onFieldChange(c: BuilderCond, field: string) {
    const cmp = fieldMeta(field)!.cmps[0];
    update(c.uid, { field, cmp, value: arityOf(cmp) === 'array' ? [] : null });
  }

  function onCmpChange(c: BuilderCond, cmp: CmpKey) {
    update(c.uid, { cmp, value: arityOf(cmp) === 'array' ? [] : null });
  }

  function valueInput(c: BuilderCond) {
    const meta = fieldMeta(c.field)!;
    const arity = arityOf(c.cmp);
    if (arity === 'none') return <div style={{ flex: 1 }} />;

    // status
    if (meta.kind === 'status') {
      const data = STATUSES.map((s) => ({ value: s, label: s }));
      return arity === 'array' ? (
        <MultiSelect
          style={{ flex: 1 }}
          data={data}
          value={(c.value as string[]) ?? []}
          onChange={(v) => update(c.uid, { value: v })}
        />
      ) : (
        <Select
          style={{ flex: 1 }}
          data={data}
          value={(c.value as string) ?? null}
          onChange={(v) => update(c.uid, { value: v })}
        />
      );
    }

    // category set (always an array of ids; is_null/not_null handled by arity 'none')
    if (meta.kind === 'category') {
      const opts = categories.map((o) => ({ value: String(o.id), label: o.name }));
      return (
        <MultiSelect
          style={{ flex: 1 }}
          searchable
          data={opts}
          value={((c.value as number[]) ?? []).map(String)}
          onChange={(v) => update(c.uid, { value: v.map(Number) })}
        />
      );
    }

    // project (single id)
    if (meta.kind === 'id') {
      const opts = projects.map((o) => ({ value: String(o.id), label: o.name }));
      return arity === 'array' ? (
        <MultiSelect
          style={{ flex: 1 }}
          data={opts}
          value={((c.value as number[]) ?? []).map(String)}
          onChange={(v) => update(c.uid, { value: v.map(Number) })}
        />
      ) : (
        <Select
          style={{ flex: 1 }}
          data={opts}
          value={c.value != null ? String(c.value) : null}
          onChange={(v) => update(c.uid, { value: v == null ? null : Number(v) })}
        />
      );
    }

    // timestamps
    if (meta.kind === 'timestamp') {
      if (c.cmp === 'within_days') {
        return (
          <NumberInput
            style={{ flex: 1 }}
            min={0}
            value={(c.value as number) ?? ''}
            onChange={(v) => update(c.uid, { value: typeof v === 'number' ? v : null })}
          />
        );
      }
      if (c.cmp === 'between') {
        const pair = (c.value as (string | null)[]) ?? [null, null];
        const setAt = (i: number, iso: string | null) => {
          const next = [pair[0] ?? null, pair[1] ?? null];
          next[i] = iso;
          update(c.uid, { value: next });
        };
        return (
          <Group style={{ flex: 1 }} grow>
            <DateTimePicker
              value={pair[0] ? new Date(pair[0]) : null}
              onChange={(d) => setAt(0, d ? d.toISOString() : null)}
            />
            <DateTimePicker
              value={pair[1] ? new Date(pair[1]) : null}
              onChange={(d) => setAt(1, d ? d.toISOString() : null)}
            />
          </Group>
        );
      }
      return (
        <DateTimePicker
          style={{ flex: 1 }}
          value={c.value ? new Date(c.value as string) : null}
          onChange={(d) => update(c.uid, { value: d ? d.toISOString() : null })}
        />
      );
    }

    // int (priority / estimate)
    if (meta.kind === 'int') {
      if (arity === 'array') {
        const data = ['0', '1', '2', '3'].map((p) => ({ value: p, label: p }));
        return (
          <MultiSelect
            style={{ flex: 1 }}
            data={data}
            value={((c.value as number[]) ?? []).map(String)}
            onChange={(v) => update(c.uid, { value: v.map(Number) })}
          />
        );
      }
      return (
        <NumberInput
          style={{ flex: 1 }}
          value={(c.value as number) ?? ''}
          onChange={(v) => update(c.uid, { value: typeof v === 'number' ? v : null })}
        />
      );
    }

    // text
    return (
      <TextInput
        style={{ flex: 1 }}
        value={(c.value as string) ?? ''}
        onChange={(e) => update(c.uid, { value: e.currentTarget.value })}
      />
    );
  }

  return (
    <Paper withBorder p="sm">
      <Stack gap="xs">
        {conds.map((c) => {
          const meta = fieldMeta(c.field)!;
          return (
            <Group key={c.uid} gap="xs" wrap="nowrap">
              <Select
                w={160}
                data={FIELDS.map((f) => ({ value: f.key, label: f.label }))}
                value={c.field}
                onChange={(v) => v && onFieldChange(c, v)}
                allowDeselect={false}
              />
              <Select
                w={140}
                data={meta.cmps.map((k) => ({ value: k, label: CMP_LABELS[k] }))}
                value={c.cmp}
                onChange={(v) => v && onCmpChange(c, v as CmpKey)}
                allowDeselect={false}
              />
              {valueInput(c)}
              <ActionIcon
                variant="subtle"
                color="red"
                aria-label="Remove"
                onClick={() => onChange(conds.filter((x) => x.uid !== c.uid))}
              >
                ✕
              </ActionIcon>
            </Group>
          );
        })}
        <Group>
          <Button variant="light" size="xs" onClick={() => onChange([...conds, newCond()])}>
            + Add filter
          </Button>
          {conds.length > 0 && (
            <Button variant="subtle" size="xs" color="gray" onClick={() => onChange([])}>
              Clear
            </Button>
          )}
        </Group>
      </Stack>
    </Paper>
  );
}
