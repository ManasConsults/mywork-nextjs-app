'use client';

import type { Task } from '@prisma/client';

import { cn } from '@/lib/utils';
import { TASK_STATUSES } from '@/lib/schemas/task.schema';
import { TaskCard } from './TaskCard';

const COLUMN_CONFIG: Record<string, { label: string; headerClass: string }> = {
  BACKLOG: {
    label: 'To Do',
    headerClass: 'border-border bg-accent/40 text-foreground',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    headerClass: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-900/20 dark:text-blue-300',
  },
  BLOCKED: {
    label: 'On Hold',
    headerClass: 'border-warning/30 bg-warning/10 text-warning',
  },
  DONE: {
    label: 'Done',
    headerClass: 'border-success/30 bg-success/10 text-success',
  },
};

export function TaskBoard({ tasks }: { tasks: Task[] }): React.JSX.Element {
  const tasksByStatus = Object.fromEntries(
    TASK_STATUSES.map((s) => [s, tasks.filter((t) => t.status === s)]),
  );

  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {TASK_STATUSES.map((status) => {
        const { label, headerClass } = COLUMN_CONFIG[status];
        const columnTasks = tasksByStatus[status];
        return (
          <div key={status} className="flex w-64 shrink-0 flex-col rounded-lg border border-border">
            <div className={cn('rounded-t-lg border-b px-3 py-2', headerClass)}>
              <span className="text-sm font-medium">{label}</span>
              <span className="ml-2 text-xs opacity-70">({columnTasks.length})</span>
            </div>
            <div className="flex flex-col gap-2 p-2">
              {columnTasks.map((task) => (
                <TaskCard key={task.id} task={task} />
              ))}
              {columnTasks.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">Empty</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
