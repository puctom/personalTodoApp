import {
  IconArrowRight,
  IconCalendarX,
  IconSquare,
  IconSquareCheckFilled,
  type Icon,
} from '@tabler/icons-react';
import { TaskStatus } from '../api/generated/todoApi';

export interface StatusMeta {
  Icon: Icon;
  color: string;
  label: string;
}

/** Per-status icon/colour/label, shared by the table control and the pickers. */
export const STATUS_META: Record<TaskStatus, StatusMeta> = {
  [TaskStatus.TODO]: { Icon: IconSquare, color: 'red', label: 'To do' },
  [TaskStatus.DONE]: { Icon: IconSquareCheckFilled, color: 'green', label: 'Done' },
  [TaskStatus.IN_PROGRESS]: { Icon: IconArrowRight, color: 'orange', label: 'In progress' },
  [TaskStatus.CANCELLED]: { Icon: IconCalendarX, color: 'dark', label: 'Cancelled' },
};

/** Logical order for status pickers (distinct from the click-cycle order). */
export const STATUS_ORDER: TaskStatus[] = [
  TaskStatus.TODO,
  TaskStatus.IN_PROGRESS,
  TaskStatus.DONE,
  TaskStatus.CANCELLED,
];
