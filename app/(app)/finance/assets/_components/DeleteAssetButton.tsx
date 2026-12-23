'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { deleteAssetAction } from '@/lib/actions/finance/asset';
import { useConfirm } from '@/components/ui/use-confirm';
import { Button } from '@/components/ui/button';

export function DeleteAssetButton({ id, name }: { id: string; name: string }): React.JSX.Element {
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function handleDelete(): Promise<void> {
    if (!(await confirm({ title: `Delete "${name}"?`, description: 'Its depreciation will no longer appear in any tax summary.', confirmLabel: 'Delete', destructive: true }))) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteAssetAction(id);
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
      <div>
        {error && <p role="alert" className="mb-1 text-xs text-destructive">{error}</p>}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleDelete}
          disabled={isPending}
          aria-label={`Delete ${name}`}
          className="min-h-11 border border-border hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive sm:min-h-8"
        >
          {isPending ? 'Deleting…' : 'Delete'}
        </Button>
      </div>
    </>
  );
}
