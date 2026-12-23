'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { deleteInvoiceAction } from '@/lib/actions/finance/invoice';
import { Button } from '@/components/ui/button';

interface DeleteInvoiceButtonProps {
  id: string;
  redirectAfterDelete?: boolean;
}

export function DeleteInvoiceButton({
  id,
  redirectAfterDelete = false,
}: DeleteInvoiceButtonProps): React.JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function handleDelete(): void {
    startTransition(async () => {
      const result = await deleteInvoiceAction(id);
      if (result.success) {
        if (redirectAfterDelete) {
          router.push('/finance/invoices');
        }
      } else {
        setError(result.error.message);
        setConfirming(false);
      }
    });
  }

  if (confirming) {
    return (
      <span className="inline-flex items-center gap-2">
        <Button size="sm" variant="destructive" onClick={handleDelete} disabled={isPending}>
          {isPending ? 'Deleting…' : 'Confirm delete'}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => { setConfirming(false); setError(null); }} disabled={isPending}>
          Cancel
        </Button>
        {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
      </span>
    );
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setConfirming(true)}
      className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
    >
      Delete
    </Button>
  );
}
