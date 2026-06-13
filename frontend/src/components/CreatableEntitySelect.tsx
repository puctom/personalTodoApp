import { CloseButton, Combobox, Input, InputBase, useCombobox } from '@mantine/core';
import { useState } from 'react';

export interface EntityOption {
  id: number;
  name: string;
}

interface Props {
  label: string;
  placeholder?: string;
  options: EntityOption[];
  value: number | null;
  onChange: (id: number | null) => void;
  onCreate: (name: string) => Promise<number>;
}

/** Select an existing category/project or create one inline (ADR-0004). */
export function CreatableEntitySelect({
  label,
  placeholder,
  options,
  value,
  onChange,
  onCreate,
}: Props) {
  const combobox = useCombobox({ onDropdownClose: () => combobox.resetSelectedOption() });
  const [search, setSearch] = useState('');

  const selectedName = options.find((o) => o.id === value)?.name ?? '';
  const trimmed = search.trim();
  const filtered = options.filter((o) => o.name.toLowerCase().includes(trimmed.toLowerCase()));
  const exactMatch = options.some((o) => o.name.toLowerCase() === trimmed.toLowerCase());

  return (
    <Combobox
      store={combobox}
      onOptionSubmit={async (val) => {
        if (val === '$create') {
          onChange(await onCreate(trimmed));
        } else {
          onChange(Number(val));
        }
        setSearch('');
        combobox.closeDropdown();
      }}
    >
      <Combobox.Target>
        <InputBase
          label={label}
          component="button"
          type="button"
          pointer
          rightSection={
            value !== null ? (
              <CloseButton
                size="sm"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChange(null)}
              />
            ) : (
              <Combobox.Chevron />
            )
          }
          rightSectionPointerEvents={value !== null ? 'all' : 'none'}
          onClick={() => combobox.toggleDropdown()}
        >
          {selectedName || <Input.Placeholder>{placeholder ?? 'None'}</Input.Placeholder>}
        </InputBase>
      </Combobox.Target>

      <Combobox.Dropdown>
        <Combobox.Search
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
          placeholder="Search or create…"
        />
        <Combobox.Options>
          {filtered.map((o) => (
            <Combobox.Option value={String(o.id)} key={o.id}>
              {o.name}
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
