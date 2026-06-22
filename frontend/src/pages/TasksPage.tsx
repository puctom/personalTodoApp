import { Button, Group, Stack, Tabs, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import type { SavedView, Task } from '../api/generated/todoApi';
import { FilterPanel } from '../components/FilterPanel';
import { HomeViews } from '../components/HomeViews';
import { ImportExportButtons } from '../components/ImportExportButtons';
import { QuickAddBar } from '../components/QuickAddBar';
import { SaveViewModal } from '../components/SaveViewModal';
import { CategoriesOverview, ProjectsOverview } from '../components/TaskOverview';
import { TaskFormModal } from '../components/TaskFormModal';
import { TaskTable } from '../components/TaskTable';
import { TemplatesModal } from '../components/TemplatesModal';
import { ViewsList } from '../components/ViewsList';
import { compile, parse, type BuilderCond, type FilterAst } from '../lib/filterAst';
import type { ViewLayout } from '../lib/task';

const DEFAULT_LAYOUT: ViewLayout = { sorting: [{ id: 'dueTime', desc: false }] };

export function TasksPage() {
  const [conds, setConds] = useState<BuilderCond[]>([]);
  const [layout, setLayout] = useState<ViewLayout>(DEFAULT_LAYOUT);
  const [formOpened, setFormOpened] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [templatesOpened, setTemplatesOpened] = useState(false);
  const [saveOpened, setSaveOpened] = useState(false);
  const [tab, setTab] = useState<string | null>('work');

  const filter = compile(conds);

  function openNew() {
    setEditing(null);
    setDuplicate(false);
    setFormOpened(true);
  }

  function openEdit(task: Task) {
    setEditing(task);
    setDuplicate(false);
    setFormOpened(true);
  }

  // Clone: prefill the form from an existing task, but save creates a new one.
  function openClone(task: Task) {
    setEditing(task);
    setDuplicate(true);
    setFormOpened(true);
  }

  function loadView(v: SavedView) {
    const rows = parse((v.filter ?? null) as unknown as FilterAst | null);
    if (rows === null) {
      notifications.show({
        color: 'yellow',
        message: 'This view uses an advanced filter that isn’t editable here',
      });
      return;
    }
    setConds(rows);
    setLayout((v.layout as ViewLayout | undefined) ?? DEFAULT_LAYOUT);
    setTab('work');
  }

  return (
    <>
      <Group justify="flex-end" mb="md">
        <ImportExportButtons />
        <Button variant="default" onClick={() => setTemplatesOpened(true)}>
          Manage presets
        </Button>
        <Button onClick={openNew}>New task</Button>
      </Group>

      <Tabs value={tab} onChange={setTab}>
        <Tabs.List mb="md">
          <Tabs.Tab value="work">Work</Tabs.Tab>
          <Tabs.Tab value="home">Home</Tabs.Tab>
          <Tabs.Tab value="categories">Categories</Tabs.Tab>
          <Tabs.Tab value="projects">Projects</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="work">
          <Stack>
            <QuickAddBar />
            <FilterPanel conds={conds} onChange={setConds} />
            <Group justify="flex-end">
              <Button variant="light" onClick={() => setSaveOpened(true)}>
                Save as view
              </Button>
            </Group>
            <TaskTable
              filter={filter}
              layout={layout}
              onLayoutChange={setLayout}
              onEdit={openEdit}
              onDuplicate={openClone}
            />
            <Title order={4} mt="lg">
              Saved views
            </Title>
            <ViewsList onLoad={loadView} />
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="home">
          <HomeViews onEdit={openEdit} onDuplicate={openClone} />
        </Tabs.Panel>

        <Tabs.Panel value="categories">
          {tab === 'categories' && (
            <CategoriesOverview onEdit={openEdit} onDuplicate={openClone} />
          )}
        </Tabs.Panel>

        <Tabs.Panel value="projects">
          {tab === 'projects' && <ProjectsOverview onEdit={openEdit} onDuplicate={openClone} />}
        </Tabs.Panel>
      </Tabs>

      <TaskFormModal
        opened={formOpened}
        onClose={() => setFormOpened(false)}
        task={editing}
        duplicate={duplicate}
      />
      <TemplatesModal opened={templatesOpened} onClose={() => setTemplatesOpened(false)} />
      <SaveViewModal
        opened={saveOpened}
        onClose={() => setSaveOpened(false)}
        filter={filter}
        layout={layout}
      />
    </>
  );
}
