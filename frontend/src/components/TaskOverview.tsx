import { Accordion, Badge, Group, Loader, Text } from '@mantine/core';
import { useState } from 'react';
import { useListCategories, useListProjects, type Task } from '../api/generated/todoApi';
import { useFilteredTasks } from '../api/hooks';
import type { FilterAst } from '../lib/filterAst';
import type { ViewLayout } from '../lib/task';
import { TaskTable } from './TaskTable';

const DEFAULT_LAYOUT: ViewLayout = { sorting: [{ id: 'dueTime', desc: false }] };

interface OverviewItem {
  key: string;
  name: string;
  count: number;
  filter: FilterAst;
}

interface OverviewProps {
  onEdit: (t: Task) => void;
  onDuplicate: (t: Task) => void;
}

/** A lazily-mounted TaskTable with its own local layout (one per opened item). */
function OverviewTable({ filter, onEdit, onDuplicate }: { filter: FilterAst } & OverviewProps) {
  const [layout, setLayout] = useState<ViewLayout>(DEFAULT_LAYOUT);
  return (
    <TaskTable
      filter={filter}
      layout={layout}
      onLayoutChange={setLayout}
      onEdit={onEdit}
      onDuplicate={onDuplicate}
    />
  );
}

/** Accordion of items; an item's table is fetched + rendered only once opened. */
function Overview({ items, onEdit, onDuplicate }: { items: OverviewItem[] } & OverviewProps) {
  const [open, setOpen] = useState<string[]>([]);
  return (
    <Accordion multiple variant="separated" value={open} onChange={setOpen}>
      {items.map((it) => (
        <Accordion.Item key={it.key} value={it.key}>
          <Accordion.Control>
            <Group justify="space-between" wrap="nowrap" w="100%" pr="md">
              <Text fw={500}>{it.name}</Text>
              <Badge variant="light" color="gray">
                {it.count}
              </Badge>
            </Group>
          </Accordion.Control>
          <Accordion.Panel>
            {open.includes(it.key) && (
              <OverviewTable filter={it.filter} onEdit={onEdit} onDuplicate={onDuplicate} />
            )}
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion>
  );
}

export function CategoriesOverview({ onEdit, onDuplicate }: OverviewProps) {
  const categories = useListCategories().data ?? [];
  const { data, isLoading } = useFilteredTasks(null);
  if (isLoading) return <Loader />;
  const all = data ?? [];

  const items: OverviewItem[] = categories.map((c) => ({
    key: String(c.id),
    name: c.name,
    count: all.filter((t) => (t.categoryIds ?? []).includes(c.id)).length,
    filter: { field: 'category', cmp: 'has_any', value: [c.id] },
  }));
  const noneCount = all.filter((t) => (t.categoryIds ?? []).length === 0).length;
  if (noneCount > 0) {
    items.push({
      key: 'none',
      name: 'Without category',
      count: noneCount,
      filter: { field: 'category', cmp: 'is_null' },
    });
  }

  if (items.length === 0) return <Text c="dimmed">No categories yet.</Text>;
  return <Overview items={items} onEdit={onEdit} onDuplicate={onDuplicate} />;
}

export function ProjectsOverview({ onEdit, onDuplicate }: OverviewProps) {
  const projects = useListProjects().data ?? [];
  const { data, isLoading } = useFilteredTasks(null);
  if (isLoading) return <Loader />;
  const all = data ?? [];

  const items: OverviewItem[] = projects.map((p) => ({
    key: String(p.id),
    name: p.name,
    count: all.filter((t) => t.projectId === p.id).length,
    filter: { field: 'project_id', cmp: 'eq', value: p.id },
  }));
  const noneCount = all.filter((t) => t.projectId == null).length;
  if (noneCount > 0) {
    items.push({
      key: 'none',
      name: 'Without project',
      count: noneCount,
      filter: { field: 'project_id', cmp: 'is_null' },
    });
  }

  if (items.length === 0) return <Text c="dimmed">No projects yet.</Text>;
  return <Overview items={items} onEdit={onEdit} onDuplicate={onDuplicate} />;
}
