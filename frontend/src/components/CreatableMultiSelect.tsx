import { CheckIcon, Combobox, Group, Pill, PillsInput, useCombobox } from '@mantine/core';
import { useState } from 'react';
import type { EntityOption } from './CreatableEntitySelect';

interface Props {
  label?: string;
  placeholder?: string;
  options: EntityOption[];
  value: number[];
  onChange: (ids: number[]) => void;
  onCreate: (name: string) => Promise<number>;
}

/** Select multiple existing entities or create one inline (ADR-0004). */
export function CreatableMultiSelect({
  label,
  placeholder,
  options,
  value,
  onChange,
  onCreate,
}: Props) {
  const combobox = useCombobox({ onDropdownClose: () => combobox.resetSelectedOption() });
  const [search, setSearch] = useState('');

  const valueSet = new Set(value);
  const selected = value.map((id) => options.find((o) => o.id === id)).filter((o) => o != null);
  const trimmed = search.trim();
  const filtered = options.filter((o) => o.name.toLowerCase().includes(trimmed.toLowerCase()));
  const exactMatch = options.some((o) => o.name.toLowerCase() === trimmed.toLowerCase());

  function toggle(id: number) {
    onChange(valueSet.has(id) ? value.filter((v) => v !== id) : [...value, id]);
  }

  async function onOptionSubmit(val: string) {
    if (val === '$create') {
      const id = await onCreate(trimmed);
      onChange([...value, id]);
      setSearch('');
    } else {
      toggle(Number(val));
    }
  }

  return (
    <Combobox store={combobox} onOptionSubmit={onOptionSubmit}>
      <Combobox.DropdownTarget>
        <PillsInput label={label} onClick={() => combobox.openDropdown()}>
          <Pill.Group>
            {selected.map((o) => (
              <Pill key={o!.id} withRemoveButton onRemove={() => toggle(o!.id)}>
                {o!.name}
              </Pill>
            ))}
            <Combobox.EventsTarget>
              <PillsInput.Field
                value={search}
                placeholder={selected.length ? undefined : (placeholder ?? 'None')}
                onFocus={() => combobox.openDropdown()}
                onChange={(e) => {
                  combobox.openDropdown();
                  setSearch(e.currentTarget.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Backspace' && search.length === 0 && value.length) {
                    e.preventDefault();
                    toggle(value[value.length - 1]);
                  }
                }}
              />
            </Combobox.EventsTarget>
          </Pill.Group>
        </PillsInput>
      </Combobox.DropdownTarget>

      <Combobox.Dropdown>
        <Combobox.Options>
          {filtered.map((o) => (
            <Combobox.Option value={String(o.id)} key={o.id} active={valueSet.has(o.id)}>
              <Group gap="sm">
                {valueSet.has(o.id) && <CheckIcon size={12} />}
                {o.name}
              </Group>
            </Combobox.Option>
          ))}
          {trimmed && !exactMatch && (
            <Combobox.Option value="$create">+ Create “{trimmed}”</Combobox.Option>
          )}
          {!filtered.length && !trimmed && <Combobox.Empty>No options yet</Combobox.Empty>}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
