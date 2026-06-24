import { Box, Flex, Paper, Stack, Text, Title } from '@mantine/core';
import { useState } from 'react';
import { useListSavedViews, type SavedView, type Task } from '../api/generated/todoApi';
import type { FilterAst } from '../lib/filterAst';
import type { ViewLayout } from '../lib/task';
import { SectionNav } from './SectionNav';
import { TaskTable } from './TaskTable';

function HomeViewCard({
  view,
  onEdit,
  onDuplicate,
}: {
  view: SavedView;
  onEdit: (t: Task) => void;
  onDuplicate: (t: Task) => void;
}) {
  const [layout, setLayout] = useState<ViewLayout>((view.layout as ViewLayout | undefined) ?? {});
  return (
    <Paper withBorder p="md">
      <Title order={3} mb="sm">{view.name}</Title>
      <TaskTable
        filter={(view.filter ?? null) as unknown as FilterAst | null}
        layout={layout}
        onLayoutChange={setLayout}
        onEdit={onEdit}
        onDuplicate={onDuplicate}
      />
    </Paper>
  );
}

export function HomeViews({
  onEdit,
  onDuplicate,
}: {
  onEdit: (t: Task) => void;
  onDuplicate: (t: Task) => void;
}) {
  const views = (useListSavedViews().data ?? []).filter((v) => v.onHomepage);
  if (!views.length) {
    return <Text c="dimmed">No views pinned to home. Toggle “Home” on a saved view.</Text>;
  }
  return (
    <Flex gap="md" align="flex-start">
      <SectionNav items={views.map((v) => ({ id: `home-view-${v.id}`, label: v.name }))} />
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Stack>
          {views.map((v) => (
            <Box key={v.id} id={`home-view-${v.id}`} style={{ scrollMarginTop: 8 }}>
              <HomeViewCard view={v} onEdit={onEdit} onDuplicate={onDuplicate} />
            </Box>
          ))}
        </Stack>
      </Box>
    </Flex>
  );
}
