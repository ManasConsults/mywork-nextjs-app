'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import {
  sendInvoiceAction,
  markPaidAction,
  cancelInvoiceAction,
  revertToDraftAction,
  sendPaymentReminderAction,
} from '@/lib/actions/finance/invoice';
import type { ResolvedStatus } from '@/lib/services/finance/invoice.service';
import { useConfirm } from '@/components/ui/use-confirm';
import { Button } from '@/components/ui/button';

interface InvoiceActionsProps {
  invoiceId: string;
  status: ResolvedStatus;
  reminderCount: number;
  lastReminderAt: Date | null;
}

export function InvoiceActions({
  invoiceId,
  status,
  reminderCount,
  lastReminderAt,
}: InvoiceActionsProps): React.JSX.Element {
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [emailWarning, setEmailWarning] = useState<string | null>(null);

  function run(
    action: () => Promise<{
      success: boolean;
      error?: { message: string } | undefined;
      emailWarning?: string;
    }>,
  ) {
    setError(null);
    setEmailWarning(null);
    startTransition(async () => {
      const result = await action();
      if (!result.success && result.error) {
        setError(result.error.message);
        return;
      }
      if ('emailWarning' in result && result.emailWarning) {
        setEmailWarning(result.emailWarning);
      }
      router.refresh();
    });
  }

  function handleSend() { run(() => sendInvoiceAction(invoiceId)); }
  function handleMarkPaid() { run(() => markPaidAction(invoiceId)); }
  async function handleCancel() {
    if (!(await confirm({ title: 'Cancel this invoice?', description: 'This cannot be undone.', confirmLabel: 'Cancel invoice', destructive: true }))) return;
    run(() => cancelInvoiceAction(invoiceId));
  }
  async function handleRevertToDraft() {
    if (!(await confirm({ title: 'Revert this invoice to draft?', description: 'Totals will be cleared and linked work logs will be un-billed.', confirmLabel: 'Revert to draft' }))) return;
    run(() => revertToDraftAction(invoiceId));
  }
  function handleSendReminder() { run(() => sendPaymentReminderAction(invoiceId)); }

  const lastReminderFormatted = lastReminderAt
    ? new Date(lastReminderAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : null;

  return (
    <>
      {confirmDialog}
      <div className="flex flex-col gap-3">
        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {emailWarning && (
          <div className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
            {emailWarning}
          </div>
        )}

        {(status === 'SENT' || status === 'OVERDUE') && reminderCount > 0 && (
          <div className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
            {reminderCount} reminder{reminderCount !== 1 ? 's' : ''} sent
            {lastReminderFormatted ? ` · last on ${lastReminderFormatted}` : ''}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {status === 'DRAFT' && (
            <>
              <Button onClick={handleSend} disabled={isPending}>Send Invoice</Button>
              <Button variant="outline" onClick={handleCancel} disabled={isPending} className="border-destructive/30 text-destructive hover:bg-destructive/10">
                Cancel Invoice
              </Button>
            </>
          )}

          {(status === 'SENT' || status === 'OVERDUE') && (
            <>
              <Button onClick={handleMarkPaid} disabled={isPending} className="bg-success text-success-foreground hover:bg-success/90">
                Mark Paid
              </Button>
              <Button variant="outline" onClick={handleSendReminder} disabled={isPending}>
                Send Notification
              </Button>
              <Button variant="outline" onClick={handleRevertToDraft} disabled={isPending}>
                Revert to Draft
              </Button>
              <Button variant="outline" onClick={handleCancel} disabled={isPending} className="border-destructive/30 text-destructive hover:bg-destructive/10">
                Cancel Invoice
              </Button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
