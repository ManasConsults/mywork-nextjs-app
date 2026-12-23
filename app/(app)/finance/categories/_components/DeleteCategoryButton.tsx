'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { deleteCategoryAction } from '@/lib/actions/finance/category';
import { useConfirm } from '@/components/ui/use-confirm';
import { Button } from '@/components/ui/button';

interface DeleteCategoryButtonProps {
  id: string;
  name: string;
}

export function DeleteCategoryButton({ id, name }: DeleteCategoryButtonProps): React.JSX.Element {
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function handleDelete(): Promise<void> {
    if (!(await confirm({ title: `Delete category "${name}"?`, description: 'This cannot be undone. Categories with transactions or subcategories cannot be deleted.', confirmLabel: 'Delete', destructive: true }))) return;

    setError(null);
    startTransition(async () => {
      const result = await deleteCategoryAction(id);
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      router.refresh();
    });
  }

  return (
    <>
      {confirmDialog}
      <div className="flex shrink-0 flex-col items-end gap-1">
        {error && <p role="alert" className="max-w-[240px] text-right text-xs text-destructive">{error}</p>}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleDelete}
          disabled={isPending}
          className="border-destructive/30 text-destructive hover:bg-destructive/10"
        >
          {isPending ? 'Deleting…' : 'Delete'}
        </Button>
      </div>
    </>
  );
}
