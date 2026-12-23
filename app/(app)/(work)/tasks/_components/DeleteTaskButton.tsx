'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { deleteTaskAction } from '@/lib/actions/task';
import { useConfirm } from '@/components/ui/use-confirm';
import { Button } from '@/components/ui/button';

export function DeleteTaskButton({ taskId }: { taskId: string }): React.JSX.Element {
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  async function handleDelete() {
    if (!(await confirm({ title: 'Delete this task?', description: 'This cannot be undone.', confirmLabel: 'Delete', destructive: true }))) return;

    startTransition(async () => {
      await deleteTaskAction(taskId);
      router.push('/tasks');
    });
  }

  return (
    <>
      {confirmDialog}
      <Button
        variant="outline"
        size="sm"
        onClick={handleDelete}
        disabled={isPending}
        className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        {isPending ? 'Deleting…' : 'Delete task'}
      </Button>
    </>
  );
}
