import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  getListCategoriesQueryKey,
  getListProjectsQueryKey,
  useAddProjectCategory,
  useCreateCategory,
  useCreateProject,
  useDeleteCategory,
  useDeleteProject,
  useListCategories,
  useListProjects,
  useRemoveProjectCategory,
  useUpdateCategory,
  useUpdateProject,
  type Category,
  type Project,
} from '../api/generated/todoApi';
import { invalidateTasks } from '../api/hooks';

export function ManagePage() {
  return (
    <Stack>
      <Title order={2}>Manage categories &amp; projects</Title>
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <CategoriesSection />
        <ProjectsSection />
      </SimpleGrid>
      <ImplicationsSection />
    </Stack>
  );
}

// --- Categories --------------------------------------------------------------

function CategoriesSection() {
  const qc = useQueryClient();
  const categories = useListCategories().data ?? [];
  const create = useCreateCategory();
  const [name, setName] = useState('');

  function add() {
    const n = name.trim();
    if (!n) return;
    create.mutate(
      { data: { name: n } },
      {
        onSuccess: () => {
          setName('');
          qc.invalidateQueries({ queryKey: getListCategoriesQueryKey() });
        },
        onError: () => notifications.show({ color: 'red', message: 'Could not add (duplicate?)' }),
      },
    );
  }

  return (
    <Paper withBorder p="md">
      <Title order={3} mb="sm">
        Categories
      </Title>
      <Group mb="sm">
        <TextInput
          style={{ flex: 1 }}
          placeholder="New category"
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <Button onClick={add} disabled={!name.trim()}>
          Add
        </Button>
      </Group>
      {categories.length === 0 ? (
        <Text c="dimmed" size="sm">
          No categories yet.
        </Text>
      ) : (
        <Table>
          <Table.Tbody>
            {categories.map((c) => (
              <CategoryRow key={c.id} cat={c} />
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Paper>
  );
}

function CategoryRow({ cat }: { cat: Category }) {
  const qc = useQueryClient();
  const [name, setName] = useState(cat.name);
  const update = useUpdateCategory();
  const del = useDeleteCategory();
  const refresh = () => qc.invalidateQueries({ queryKey: getListCategoriesQueryKey() });

  function save() {
    const n = name.trim();
    if (!n || n === cat.name) {
      setName(cat.name);
      return;
    }
    update.mutate(
      { id: cat.id, data: { name: n } },
      {
        onSuccess: refresh,
        onError: () => {
          setName(cat.name);
          notifications.show({ color: 'red', message: 'Rename failed (duplicate?)' });
        },
      },
    );
  }

  function remove() {
    modals.openConfirmModal({
      title: 'Delete category',
      children: (
        <Text size="sm">
          Delete “{cat.name}”? It will be removed from all tasks and projects (tasks are kept).
        </Text>
      ),
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: () =>
        del.mutate(
          { id: cat.id },
          {
            onSuccess: () => {
              refresh();
              qc.invalidateQueries({ queryKey: getListProjectsQueryKey() });
              invalidateTasks(qc);
            },
          },
        ),
    });
  }

  return (
    <Table.Tr>
      <Table.Td>
        <TextInput
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </Table.Td>
      <Table.Td width={40}>
        <ActionIcon variant="subtle" color="red" aria-label="Delete" onClick={remove}>
          ✕
        </ActionIcon>
      </Table.Td>
    </Table.Tr>
  );
}

// --- Projects ----------------------------------------------------------------

function ProjectsSection() {
  const qc = useQueryClient();
  const projects = useListProjects().data ?? [];
  const create = useCreateProject();
  const [name, setName] = useState('');

  function add() {
    const n = name.trim();
    if (!n) return;
    create.mutate(
      { data: { name: n } },
      {
        onSuccess: () => {
          setName('');
          qc.invalidateQueries({ queryKey: getListProjectsQueryKey() });
        },
        onError: () => notifications.show({ color: 'red', message: 'Could not add (duplicate?)' }),
      },
    );
  }

  return (
    <Paper withBorder p="md">
      <Title order={3} mb="sm">
        Projects
      </Title>
      <Group mb="sm">
        <TextInput
          style={{ flex: 1 }}
          placeholder="New project"
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <Button onClick={add} disabled={!name.trim()}>
          Add
        </Button>
      </Group>
      {projects.length === 0 ? (
        <Text c="dimmed" size="sm">
          No projects yet.
        </Text>
      ) : (
        <Table>
          <Table.Tbody>
            {projects.map((p) => (
              <ProjectRow key={p.id} proj={p} />
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Paper>
  );
}

function ProjectRow({ proj }: { proj: Project }) {
  const qc = useQueryClient();
  const [name, setName] = useState(proj.name);
  const update = useUpdateProject();
  const del = useDeleteProject();
  const refresh = () => qc.invalidateQueries({ queryKey: getListProjectsQueryKey() });

  function save(archived = proj.archived) {
    const n = name.trim() || proj.name;
    if (n === proj.name && archived === proj.archived) return;
    update.mutate(
      { id: proj.id, data: { name: n, archived } },
      {
        onSuccess: refresh,
        onError: () => {
          setName(proj.name);
          notifications.show({ color: 'red', message: 'Save failed (duplicate?)' });
        },
      },
    );
  }

  function remove() {
    modals.openConfirmModal({
      title: 'Delete project',
      children: (
        <Text size="sm">Delete “{proj.name}”? It will be unassigned from its tasks (tasks are kept).</Text>
      ),
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: () =>
        del.mutate(
          { id: proj.id },
          {
            onSuccess: () => {
              refresh();
              invalidateTasks(qc);
            },
          },
        ),
    });
  }

  return (
    <Table.Tr>
      <Table.Td>
        <TextInput
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          onBlur={() => save()}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </Table.Td>
      <Table.Td width={120}>
        <Switch
          size="sm"
          label="Archived"
          checked={proj.archived}
          onChange={(e) => save(e.currentTarget.checked)}
        />
      </Table.Td>
      <Table.Td width={40}>
        <ActionIcon variant="subtle" color="red" aria-label="Delete" onClick={remove}>
          ✕
        </ActionIcon>
      </Table.Td>
    </Table.Tr>
  );
}

// --- Implications (project → category) ---------------------------------------

function ImplicationsSection() {
  const qc = useQueryClient();
  const categories = useListCategories().data ?? [];
  const projects = useListProjects().data ?? [];
  const add = useAddProjectCategory();
  const remove = useRemoveProjectCategory();
  const refresh = () => qc.invalidateQueries({ queryKey: getListProjectsQueryKey() });

  function toggle(proj: Project, categoryId: number, checked: boolean) {
    if (checked) {
      add.mutate({ id: proj.id, data: { categoryId } }, { onSuccess: refresh });
    } else {
      remove.mutate({ id: proj.id, categoryId }, { onSuccess: refresh });
    }
  }

  return (
    <Paper withBorder p="md">
      <Title order={3} mb="xs">
        Project → implied categories
      </Title>
      <Text c="dimmed" size="sm" mb="sm">
        Checked categories are added to a new task by default when the project is chosen at creation.
      </Text>
      {projects.length === 0 || categories.length === 0 ? (
        <Text c="dimmed" size="sm">
          Add at least one project and one category to define implications.
        </Text>
      ) : (
        <Table withTableBorder withColumnBorders>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Project \ Category</Table.Th>
              {categories.map((c) => (
                <Table.Th key={c.id}>{c.name}</Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {projects.map((p) => {
              const implied = new Set(p.categoryIds ?? []);
              return (
                <Table.Tr key={p.id}>
                  <Table.Td>{p.name}</Table.Td>
                  {categories.map((c) => (
                    <Table.Td key={c.id}>
                      <Checkbox
                        checked={implied.has(c.id)}
                        onChange={(e) => toggle(p, c.id, e.currentTarget.checked)}
                      />
                    </Table.Td>
                  ))}
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      )}
    </Paper>
  );
}
