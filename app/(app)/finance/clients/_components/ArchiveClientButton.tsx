'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { archiveClientAction } from '@/lib/actions/finance/client';
import { useConfirm } from '@/components/ui/use-confirm';
import { Button } from '@/components/ui/button';

interface ArchiveClientButtonProps {
  clientId: string;
  clientName: string;
}

export function ArchiveClientButton({
  clientId,
  clientName,
}: ArchiveClientButtonProps): React.JSX.Element {
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function handleArchive() {
    if (!(await confirm({ title: `Archive "${clientName}"?`, description: 'This will hide the client from your active client list.', confirmLabel: 'Archive' }))) return;

    setError(null);
    startTransition(async () => {
      const result = await archiveClientAction(clientId);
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
