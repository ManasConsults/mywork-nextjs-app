'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { useConfirm } from '@/components/ui/use-confirm';
import { Button } from '@/components/ui/button';

interface DeleteNoteButtonProps {
  id: string;
  title: string;
  action: (id: string) => Promise<{ success: boolean; error?: { message: string } }>;
}

export function DeleteNoteButton({ id, title, action }: DeleteNoteButtonProps): React.JSX.Element {
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  async function handleDelete() {
    if (!(await confirm({ title: `Delete "${title}"?`, description: 'This cannot be undone.', confirmLabel: 'Delete', destructive: true }))) return;
    startTransition(async () => {
      await action(id);
      router.push('/notes');
    });
  }

  return (
    <>
      {confirmDialog}
      <Button
        variant="ghost"
        size="sm"
        onClick={handleDelete}
        disabled={isPending}
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        {isPending ? 'Deleting…' : 'Delete note'}
      </Button>
    </>
  );
}
