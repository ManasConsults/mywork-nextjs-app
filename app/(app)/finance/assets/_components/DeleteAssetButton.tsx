'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { deleteAssetAction } from '@/lib/actions/finance/asset';
import { Button } from '@/components/ui/button';

export function DeleteAssetButton({ id, name }: { id: string; name: string }): React.JSX.Element {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleDelete(): void {
    if (!window.confirm(`Delete "${name}"? Its depreciation will no longer appear in any tax summary.`)) return;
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
    <div>
      {error && <p className="mb-1 text-xs text-red-600 dark:text-red-400">{error}</p>}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleDelete}
        disabled={isPending}
        aria-label={`Delete ${name}`}
        className="min-h-11 border border-border hover:border-red-300 hover:bg-red-50 hover:text-red-700 sm:min-h-8 dark:hover:border-red-700 dark:hover:bg-red-900/20 dark:hover:text-red-400"
      >
        {isPending ? 'Deleting…' : 'Delete'}
      </Button>
    </div>
  );
}
