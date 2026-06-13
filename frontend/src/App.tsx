import { Button, Container, Group, Stack, Title } from '@mantine/core';
import { useState } from 'react';
import type { Task } from './api/generated/todoApi';
import { QuickAddBar } from './components/QuickAddBar';
import { TaskFormModal } from './components/TaskFormModal';
import { TaskTable } from './components/TaskTable';
import { TemplatesModal } from './components/TemplatesModal';

export default function App() {
  const [formOpened, setFormOpened] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [templatesOpened, setTemplatesOpened] = useState(false);

  function openNew() {
    setEditing(null);
    setFormOpened(true);
  }

  function openEdit(task: Task) {
    setEditing(task);
    setFormOpened(true);
  }

  return (
    <Container size="xl" py="xl">
      <Stack>
        <Group justify="space-between">
          <Title order={1}>Tasks</Title>
          <Group>
            <Button variant="default" onClick={() => setTemplatesOpened(true)}>
              Manage presets
            </Button>
            <Button onClick={openNew}>New task</Button>
          </Group>
        </Group>

        <QuickAddBar />
        <TaskTable onEdit={openEdit} />
      </Stack>

      <TaskFormModal opened={formOpened} onClose={() => setFormOpened(false)} task={editing} />
      <TemplatesModal opened={templatesOpened} onClose={() => setTemplatesOpened(false)} />
    </Container>
  );
}
