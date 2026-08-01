import { Box, Button, Flex, Group, Stack, Switch, Tabs, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import {
  getListSavedViewsQueryKey,
  useUpdateSavedView,
  type SavedView,
  type SavedViewInputFilter,
  type SavedViewInputLayout,
  type Task,
} from '../api/generated/todoApi';
import { FilterPanel } from '../components/FilterPanel';
import { HomeViews } from '../components/HomeViews';
import { ImportExportButtons } from '../components/ImportExportButtons';
import { SaveViewModal } from '../components/SaveViewModal';
import { SectionNav } from '../components/SectionNav';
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
  const [tab, setTab] = useState<string | null>('home');
  // All Tasks: hide DONE/CANCELLED finished more than a few days ago (declutter).
  const [hideStaleCompleted, setHideStaleCompleted] = useState(true);
  // The saved view currently loaded for editing (Save → Update that view in place).
  const [editingView, setEditingView] = useState<SavedView | null>(null);

  const qc = useQueryClient();
  const updateView = useUpdateSavedView();
  const filter = compile(conds);

  function updateCurrentView() {
    if (!editingView) return;
    updateView.mutate(
      {
        id: editingView.id,
        data: {
          name: editingView.name,
          filter: (filter ?? null) as unknown as SavedViewInputFilter,
          layout: layout as unknown as SavedViewInputLayout,
          onHomepage: editingView.onHomepage,
          position: editingView.position,
        },
      },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getListSavedViewsQueryKey() });
          notifications.show({ message: `Updated “${editingView.name}”` });
        },
        onError: () => notifications.show({ color: 'red', message: 'Could not update view' }),
      },
    );
  }

  function openNew() {
    setEditing(null);
    setDuplicate(false);
    setFormOpened(true);
  }

  // Stable identities so TaskTable's memoized columns/rows don't churn when this
  // page re-renders (e.g. opening a modal, switching tabs).
  const openEdit = useCallback((task: Task) => {
    setEditing(task);
    setDuplicate(false);
    setFormOpened(true);
  }, []);

  // Clone: prefill the form from an existing task, but save creates a new one.
  const openClone = useCallback((task: Task) => {
    setEditing(task);
    setDuplicate(true);
    setFormOpened(true);
  }, []);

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
    setEditingView(v);
    setTab('all');
  }

  return (
    <>
      <Group justify="flex-end" mb="md">
        <ImportExportButtons />
        <Button variant="default" onClick={() => setTemplatesOpened(true)}>
          Manage task prefills
        </Button>
        <Button onClick={openNew}>New task</Button>
      </Group>

      <Tabs value={tab} onChange={setTab}>
        <Tabs.List mb="md">
          <Tabs.Tab value="home">Home</Tabs.Tab>
          <Tabs.Tab value="all">All Tasks</Tabs.Tab>
          <Tabs.Tab value="categories">Categories</Tabs.Tab>
          <Tabs.Tab value="projects">Projects</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="all">
          <Flex gap="md" align="flex-start">
            <SectionNav
              items={[
                { id: 'work-filters', label: 'Filters' },
                { id: 'work-tasks', label: 'Tasks' },
                { id: 'work-views', label: 'Saved views' },
              ]}
            />
            <Box style={{ flex: 1, minWidth: 0 }}>
              <Stack>
                <Box id="work-filters" style={{ scrollMarginTop: 8 }}>
                  <Stack>
                    <FilterPanel conds={conds} onChange={setConds} />
                    <Group justify="flex-end" align="center">
                      {editingView && (
                        <>
                          <Text size="sm" c="dimmed">
                            Editing “{editingView.name}”
                          </Text>
                          <Button
                            variant="subtle"
                            color="gray"
                            onClick={() => setEditingView(null)}
                          >
                            Stop editing
                          </Button>
                          <Button
                            variant="light"
                            loading={updateView.isPending}
                            onClick={updateCurrentView}
                          >
                            Update view
                          </Button>
                        </>
                      )}
                      <Button
                        variant={editingView ? 'default' : 'light'}
                        onClick={() => setSaveOpened(true)}
                      >
                        {editingView ? 'Save as new' : 'Save as view'}
                      </Button>
                    </Group>
                  </Stack>
                </Box>
                <Box id="work-tasks" style={{ scrollMarginTop: 8 }}>
                  <Group justify="flex-end" mb="xs">
                    <Switch
                      size="xs"
                      label="Hide completed/cancelled older than 3 days"
                      checked={hideStaleCompleted}
                      onChange={(e) => setHideStaleCompleted(e.currentTarget.checked)}
                    />
                  </Group>
                  <TaskTable
                    filter={filter}
                    layout={layout}
                    onLayoutChange={setLayout}
                    onEdit={openEdit}
                    onDuplicate={openClone}
                    hideStaleCompleted={hideStaleCompleted}
                  />
                </Box>
                <Box id="work-views" style={{ scrollMarginTop: 8 }}>
                  <Title order={4} mt="lg">
                    Saved views
                  </Title>
                  <ViewsList onLoad={loadView} />
                </Box>
              </Stack>
            </Box>
          </Flex>
        </Tabs.Panel>

        <Tabs.Panel value="home">
          <HomeViews onEdit={openEdit} onDuplicate={openClone} />
        </Tabs.Panel>

        <Tabs.Panel value="categories">
          {tab === 'categories' && <CategoriesOverview onEdit={openEdit} onDuplicate={openClone} />}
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
