import { Button, FileButton } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import {
  exportTasks,
  getListCategoriesQueryKey,
  getListProjectsQueryKey,
  importTasks,
  type TaskExport,
} from '../api/generated/todoApi';
import { invalidateTasks } from '../api/hooks';

/** Page-level Export (download JSON) / Import (upload JSON) of the task bundle. */
export function ImportExportButtons() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const resetFile = useRef<() => void>(null);

  async function handleExport() {
    setBusy(true);
    try {
      const bundle = await exportTasks();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `todo-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      notifications.show({ color: 'red', message: 'Export failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleImport(file: File | null) {
    if (!file) return;
    setBusy(true);
    try {
      const bundle = JSON.parse(await file.text()) as TaskExport;
      const result = await importTasks(bundle);
      invalidateTasks(qc);
      qc.invalidateQueries({ queryKey: getListCategoriesQueryKey() });
      qc.invalidateQueries({ queryKey: getListProjectsQueryKey() });
      notifications.show({
        message:
          `Imported ${result.importedTasks} tasks ` +
          `(+${result.createdCategories} categories, +${result.createdProjects} projects, ` +
          `${result.importedLinks} links)`,
      });
    } catch {
      notifications.show({ color: 'red', message: 'Import failed — is this a valid export file?' });
    } finally {
      setBusy(false);
      resetFile.current?.(); // allow re-importing the same file
    }
  }

  return (
    <>
      <Button variant="default" loading={busy} onClick={handleExport}>
        Export
      </Button>
      <FileButton accept="application/json" resetRef={resetFile} onChange={handleImport}>
        {(props) => (
          <Button variant="default" loading={busy} {...props}>
            Import
          </Button>
        )}
      </FileButton>
    </>
  );
}
