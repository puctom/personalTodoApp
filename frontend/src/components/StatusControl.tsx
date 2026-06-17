import { ActionIcon, Tooltip } from '@mantine/core';
import {
  IconArrowRight,
  IconCalendarX,
  IconSquare,
  IconSquareCheckFilled,
  type Icon,
} from '@tabler/icons-react';
import { useSetTaskStatus } from '../api/hooks';
import { TaskStatus, type Task } from '../api/generated/todoApi';

interface StatusMeta {
  Icon: Icon;
  color: string;
  label: string;
}

const STATUS_META: Record<TaskStatus, StatusMeta> = {
  [TaskStatus.TODO]: { Icon: IconSquare, color: 'red', label: 'To do' },
  [TaskStatus.DONE]: { Icon: IconSquareCheckFilled, color: 'green', label: 'Done' },
  [TaskStatus.IN_PROGRESS]: { Icon: IconArrowRight, color: 'orange', label: 'In progress' },
  [TaskStatus.CANCELLED]: { Icon: IconCalendarX, color: 'dark', label: 'Cancelled' },
};

/** Click order through the four statuses (loops back to the start). */
const STATUS_CYCLE: TaskStatus[] = [
  TaskStatus.TODO,
  TaskStatus.DONE,
  TaskStatus.IN_PROGRESS,
  TaskStatus.CANCELLED,
];

/**
 * A checkbox-like status toggle: shows an icon for the current status and cycles
 * to the next on click, persisting optimistically (see useSetTaskStatus).
 */
export function StatusControl({ task }: { task: Task }) {
  const setStatus = useSetTaskStatus();
  const meta = STATUS_META[task.status] ?? STATUS_META[TaskStatus.TODO];
  const { Icon: StatusIcon } = meta;

  function cycle() {
    const i = STATUS_CYCLE.indexOf(task.status);
    const next = STATUS_CYCLE[(i + 1) % STATUS_CYCLE.length];
    setStatus.mutate({ task, status: next });
  }

  return (
    <Tooltip label={meta.label} withArrow>
      <ActionIcon
        variant="subtle"
        color={meta.color}
        onClick={cycle}
        aria-label={`Status: ${meta.label}. Click to change.`}
      >
        <StatusIcon size={20} />
      </ActionIcon>
    </Tooltip>
  );
}
