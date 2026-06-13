import { Container, Loader, Table, Text, Title } from '@mantine/core';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { useListTasks, type Task } from './api/generated/todoApi';

const columnHelper = createColumnHelper<Task>();

// Minimal column set for the Phase 1 skeleton; column visibility/order/sort and
// saved layouts arrive in Phases 2-3.
const columns = [
  columnHelper.accessor('title', { header: 'Title' }),
  columnHelper.accessor('status', { header: 'Status' }),
  columnHelper.accessor('priority', { header: 'Priority' }),
  columnHelper.accessor('dueTime', {
    header: 'Due',
    cell: (info) => {
      const value = info.getValue();
      return value ? new Date(value).toLocaleString() : '—';
    },
  }),
];

export default function App() {
  const { data, isLoading, isError } = useListTasks();
  const tasks = data?.data ?? [];

  const table = useReactTable({
    data: tasks,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <Container size="lg" py="xl">
      <Title order={1} mb="md">
        Tasks
      </Title>

      {isLoading && <Loader />}
      {isError && <Text c="red">Failed to load tasks.</Text>}

      {!isLoading && !isError && (
        <Table striped highlightOnHover withTableBorder>
          <Table.Thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <Table.Tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <Table.Th key={header.id}>
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </Table.Th>
                ))}
              </Table.Tr>
            ))}
          </Table.Thead>
          <Table.Tbody>
            {table.getRowModel().rows.map((row) => (
              <Table.Tr key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <Table.Td key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Container>
  );
}
