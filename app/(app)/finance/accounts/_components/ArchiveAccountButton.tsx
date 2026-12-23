'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { archiveAccountAction } from '@/lib/actions/finance/account';
import { useConfirm } from '@/components/ui/use-confirm';
import { Button } from '@/components/ui/button';

interface ArchiveAccountButtonProps {
  accountId: string;
  accountName: string;
}

export function ArchiveAccountButton({
  accountId,
  accountName,
}: ArchiveAccountButtonProps): React.JSX.Element {
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function handleArchive() {
    if (!(await confirm({ title: `Archive "${accountName}"?`, description: 'This will hide the account from your finance views.', confirmLabel: 'Archive' }))) return;

    setError(null);
    startTransition(async () => {
      const result = await archiveAccountAction(accountId);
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
        <Button type="button" variant="outline" size="sm" onClick={handleArchive} disabled={isPending} className="hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive">
          {isPending ? 'Archiving…' : 'Archive'}
        </Button>
      </div>
    </>
  );
}
