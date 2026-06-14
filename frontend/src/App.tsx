import { Button, Center, Container, Group, Loader, Stack, Tabs, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { SavedView, Task } from './api/generated/todoApi';
import { ME_KEY, useLogout, useMe } from './api/auth';
import { setOnUnauthorized } from './api/mutator';
import { FilterPanel } from './components/FilterPanel';
import { HomeViews } from './components/HomeViews';
import { LoginPage } from './components/LoginPage';
import { QuickAddBar } from './components/QuickAddBar';
import { SaveViewModal } from './components/SaveViewModal';
import { TaskFormModal } from './components/TaskFormModal';
import { TaskTable } from './components/TaskTable';
import { TemplatesModal } from './components/TemplatesModal';
import { ViewsList } from './components/ViewsList';
import { compile, parse, type BuilderCond, type FilterAst } from './lib/filterAst';
import type { ViewLayout } from './lib/task';

const DEFAULT_LAYOUT: ViewLayout = { sorting: [{ id: 'dueTime', desc: false }] };

export default function App() {
  const qc = useQueryClient();
  const me = useMe();
  const logout = useLogout();

  const [conds, setConds] = useState<BuilderCond[]>([]);
  const [layout, setLayout] = useState<ViewLayout>(DEFAULT_LAYOUT);
  const [formOpened, setFormOpened] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [templatesOpened, setTemplatesOpened] = useState(false);
  const [saveOpened, setSaveOpened] = useState(false);
  const [tab, setTab] = useState<string | null>('work');

  // A 401 on any data call (expired session) → drop the user → show login.
  useEffect(() => {
    setOnUnauthorized(() => qc.setQueryData(ME_KEY, null));
  }, [qc]);

  const filter = compile(conds);

  function openNew() {
    setEditing(null);
    setFormOpened(true);
  }

  function openEdit(task: Task) {
    setEditing(task);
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

  if (me.isLoading) {
    return (
      <Center mih="100vh">
        <Loader />
      </Center>
    );
  }
  if (!me.data) {
    return <LoginPage />;
  }

  return (
    <Container size="xl" py="xl">
      <Group justify="space-between" mb="md">
        <Title order={1}>Tasks</Title>
        <Group>
          <Text c="dimmed" size="sm">
            {me.data.username}
          </Text>
          <Button variant="default" onClick={() => setTemplatesOpened(true)}>
            Manage presets
          </Button>
          <Button onClick={openNew}>New task</Button>
          <Button variant="subtle" color="gray" onClick={() => logout.mutate()}>
            Sign out
          </Button>
        </Group>
      </Group>

      <Tabs value={tab} onChange={setTab}>
        <Tabs.List mb="md">
          <Tabs.Tab value="work">Work</Tabs.Tab>
          <Tabs.Tab value="home">Home</Tabs.Tab>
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
            <TaskTable filter={filter} layout={layout} onLayoutChange={setLayout} onEdit={openEdit} />
            <Title order={4} mt="lg">
              Saved views
            </Title>
            <ViewsList onLoad={loadView} />
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="home">
          <HomeViews onEdit={openEdit} />
        </Tabs.Panel>
      </Tabs>

      <TaskFormModal opened={formOpened} onClose={() => setFormOpened(false)} task={editing} />
      <TemplatesModal opened={templatesOpened} onClose={() => setTemplatesOpened(false)} />
      <SaveViewModal
        opened={saveOpened}
        onClose={() => setSaveOpened(false)}
        filter={filter}
        layout={layout}
      />
    </Container>
  );
}
