import { Box, Burger, Drawer, NavLink, Stack } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';

export interface NavItem {
  id: string;
  label: string;
}

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * In-page section navigation: a sticky rail to the left of the content on
 * desktop, and an on-demand drawer (burger) on small screens. Clicking an item
 * scrolls to the section whose element has the matching id.
 */
export function SectionNav({ items }: { items: NavItem[] }) {
  const [opened, { open, close }] = useDisclosure(false);
  if (items.length === 0) return null;

  const links = items.map((it) => (
    <NavLink
      key={it.id}
      component="button"
      label={it.label}
      onClick={() => {
        scrollToId(it.id);
        close();
      }}
    />
  ));

  return (
    <>
      <Box
        visibleFrom="md"
        style={{ position: 'sticky', top: 16, alignSelf: 'flex-start', width: 180, flexShrink: 0 }}
      >
        <Stack gap={2}>{links}</Stack>
      </Box>
      <Box hiddenFrom="md">
        <Burger opened={opened} onClick={open} size="sm" aria-label="Open section navigation" />
        <Drawer opened={opened} onClose={close} title="Sections" size="xs">
          <Stack gap={2}>{links}</Stack>
        </Drawer>
      </Box>
    </>
  );
}
