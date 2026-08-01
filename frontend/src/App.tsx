import { Button, Center, Container, Group, Loader, Text, Title } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { ME_KEY, useLogout, useMe } from './api/auth';
import { setOnUnauthorized } from './api/mutator';
import { LoginPage } from './components/LoginPage';
import { ManagePage } from './pages/ManagePage';
import { TaskPage } from './pages/TaskPage';
import { TasksPage } from './pages/TasksPage';

export default function App() {
  const qc = useQueryClient();
  const me = useMe();
  const logout = useLogout();

  // A 401 on any data call (expired session) → drop the user → show login.
  useEffect(() => {
    setOnUnauthorized(() => qc.setQueryData(ME_KEY, null));
  }, [qc]);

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
        <Group gap="md">
          <Title order={1}>Tasks</Title>
          <Button component={Link} to="/" variant="subtle">
            Tasks
          </Button>
          <Button component={Link} to="/manage" variant="subtle">
            Manage
          </Button>
        </Group>
        <Group>
          <Text c="dimmed" size="sm">
            {me.data.username}
          </Text>
          <Button variant="subtle" color="gray" onClick={() => logout.mutate()}>
            Sign out
          </Button>
        </Group>
      </Group>

      <Routes>
        <Route path="/" element={<TasksPage />} />
        <Route path="/tasks/:id" element={<TaskPage />} />
        <Route path="/manage" element={<ManagePage />} />
      </Routes>
    </Container>
  );
}
