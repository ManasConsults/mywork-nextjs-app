import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { getServerSession } from 'next-auth';
import type { Metadata } from 'next';

import { authOptions } from '@/lib/auth/auth';
import { getTasksByUser } from '@/lib/services/task.service';
import { TaskBoard } from '../_components/TaskBoard';
import { RememberTaskView } from '../_components/RememberTaskView';

export const metadata: Metadata = { title: 'MyWork — Task Board' };

export default async function TaskBoardPage(): Promise<React.JSX.Element> {
  const session = await getServerSession(authOptions);
  const userId = session!.user.id;

  const tasks = await getTasksByUser(userId);

  return (
    <div>
      <RememberTaskView view="board" />
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/tasks?view=list"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            List view
          </Link>
          <Link
            href="/tasks/new?from=board"
            className={buttonVariants()}
          >
            New task
          </Link>
        </div>
      </div>
      <TaskBoard tasks={tasks} />
    </div>
  );
}
