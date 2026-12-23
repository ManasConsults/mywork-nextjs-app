'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Account, Category, Transaction } from '@prisma/client';

import { createTransactionAction, updateTransactionAction } from '@/lib/actions/finance/transaction';
import { createTransactionSchema, updateTransactionSchema } from '@/lib/schemas/finance/transaction.schema';
import { toMinorUnit } from '@/lib/utils/money';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type TransactionWithRelations = Transaction & {
  account: { name: string };
  category: { name: string; type: string };
};

const TRANSACTION_TYPES = [
  { value: 'INCOME', label: 'Income' },
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'TRANSFER_OUT', label: 'Transfer Out' },
  { value: 'TRANSFER_IN', label: 'Transfer In' },
] as const;

type TxType = (typeof TRANSACTION_TYPES)[number]['value'];

const WORK_CONTEXT_OPTIONS = [
  { value: 'EMPLOYED', label: 'Day Job' },
  { value: 'SOLE_TRADER', label: 'Sole Trading' },
] as const;

interface FieldErrors {
  type?: string[];
  accountId?: string[];
  amount?: string[];
  gstAmount?: string[];
  date?: string[];
  categoryId?: string[];
  description?: string[];
  reference?: string[];
  workContext?: string[];
  transferToAccountId?: string[];
  recurFrequency?: string[];
  recurEndsAt?: string[];
}

interface TransactionFormProps {
  transaction?: TransactionWithRelations;
  accounts: Account[];
  categories: Category[];
  employmentType: string;
  gstRegistered: boolean;
}

function todayIso(): string {
  return new Date().toISOString().split('T')[0];
}

export function TransactionForm({
  transaction,
  accounts,
  categories,
  employmentType,
  gstRegistered,
}: TransactionFormProps): React.JSX.Element {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rootError, setRootError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const isEdit = !!transaction;
  const showWorkContext = employmentType === 'BOTH';

  const [isRecurring, setIsRecurring] = useState(false);
  const [selectedFrequency, setSelectedFrequency] = useState('MONTHLY');
  const [selectedType, setSelectedType] = useState<TxType>((transaction?.type as TxType) ?? 'EXPENSE');
  const [accountId, setAccountId] = useState(transaction?.accountId ?? '');
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? '');
  const [transferToAccountId, setTransferToAccountId] = useState('');
  const [workContext, setWorkContext] = useState(transaction?.workContext ?? '');
  const [gst, setGst] = useState(transaction?.gstAmount != null ? (transaction.gstAmount / 100).toFixed(2) : '');
  const amountRef = useRef<HTMLInputElement>(null);

  const selectedCategory = categories.find((c) => c.id === categoryId);
  // GST credits only exist for a registered business's purchases
  const showGst = gstRegistered && selectedType === 'EXPENSE' && selectedCategory?.type === 'BUSINESS';

  function fillGstFromAmount(): void {
    const amount = parseFloat(amountRef.current?.value ?? '');
    if (!isNaN(amount) && amount > 0) setGst((amount / 11).toFixed(2));
  }

  const showTransferDest = selectedType === 'TRANSFER_OUT';
  // TRANSFER_IN is only created as the paired half of a TRANSFER_OUT; offer it solely when editing one
  const typeOptions = TRANSACTION_TYPES.filter((t) => t.value !== 'TRANSFER_IN' || transaction?.type === 'TRANSFER_IN');
  const defaultDate = transaction?.date ? new Date(transaction.date).toISOString().split('T')[0] : todayIso();
  const defaultAmountDecimal = transaction?.amount != null ? (transaction.amount / 100).toFixed(2) : '';

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);

    const amountDecimal = parseFloat(fd.get('amount') as string);
    if (isNaN(amountDecimal) || amountDecimal <= 0) {
      setFieldErrors({ amount: ['Amount must be a positive number, e.g. 12.50'] });
      return;
    }

    const gstDecimal = showGst && gst.trim() !== '' ? parseFloat(gst) : null;
    if (gstDecimal !== null && (isNaN(gstDecimal) || gstDecimal < 0)) {
      setFieldErrors({ gstAmount: ['GST must be zero or a positive number'] });
      return;
    }

    const raw = {
      type: selectedType,
      accountId,
      categoryId,
      amount: toMinorUnit(amountDecimal),
      gstAmount: gstDecimal === null ? null : toMinorUnit(gstDecimal),
      date: fd.get('date') as string,
      description: (fd.get('description') as string).trim() || undefined,
      reference: (fd.get('reference') as string).trim() || undefined,
      workContext: showWorkContext && workContext ? (workContext as 'EMPLOYED' | 'SOLE_TRADER') : undefined,
      transferToAccountId: selectedType === 'TRANSFER_OUT' ? transferToAccountId || undefined : undefined,
      isRecurring: !isEdit && isRecurring ? true : undefined,
      recurFrequency: !isEdit && isRecurring ? (selectedFrequency as 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY') : undefined,
      recurEndsAt: !isEdit && isRecurring ? ((fd.get('recurEndsAt') as string) || undefined) : undefined,
    };

    if (isEdit) {
      const parsed = updateTransactionSchema.safeParse(raw);
      if (!parsed.success) { setFieldErrors(parsed.error.flatten().fieldErrors as FieldErrors); return; }
      setFieldErrors({}); setRootError(null);
      startTransition(async () => {
        const result = await updateTransactionAction(transaction.id, parsed.data);
        if (!result.success) { setRootError(result.error.message); if (result.error.fields) setFieldErrors(result.error.fields as FieldErrors); return; }
        router.push('/finance/transactions');
      });
    } else {
      const parsed = createTransactionSchema.safeParse(raw);
      if (!parsed.success) { setFieldErrors(parsed.error.flatten().fieldErrors as FieldErrors); return; }
      setFieldErrors({}); setRootError(null);
      startTransition(async () => {
        const result = await createTransactionAction(parsed.data);
        if (!result.success) { setRootError(result.error.message); if (result.error.fields) setFieldErrors(result.error.fields as FieldErrors); return; }
        router.push('/finance/transactions');
      });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {rootError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {rootError}
        </div>
      )}

      {isEdit && transaction?.isRecurring && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-primary">
          This is a recurring transaction template. Edits apply to this occurrence only.
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label>Type <span aria-hidden="true" className="text-destructive">*</span></Label>
        <Select value={selectedType} onValueChange={(v) => setSelectedType(v as TxType)} disabled={isPending}>
          <SelectTrigger aria-invalid={!!fieldErrors.type}><SelectValue /></SelectTrigger>
          <SelectContent>
            {typeOptions.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
          </SelectContent>
        </Select>
        {fieldErrors.type?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.type[0]}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Account <span aria-hidden="true" className="text-destructive">*</span></Label>
        <Select value={accountId} onValueChange={setAccountId} disabled={isPending}>
          <SelectTrigger aria-invalid={!!fieldErrors.accountId}><SelectValue placeholder="Select an account…" /></SelectTrigger>
          <SelectContent>
            {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {fieldErrors.accountId?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.accountId[0]}</p>}
      </div>

      {showTransferDest && (
        <div className="flex flex-col gap-1.5">
          <Label>Transfer to account <span aria-hidden="true" className="text-destructive">*</span></Label>
          <Select value={transferToAccountId} onValueChange={setTransferToAccountId} disabled={isPending}>
            <SelectTrigger aria-invalid={!!fieldErrors.transferToAccountId}><SelectValue placeholder="Select destination account…" /></SelectTrigger>
            <SelectContent>
              {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {fieldErrors.transferToAccountId?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.transferToAccountId[0]}</p>}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="amount">Amount <span aria-hidden="true" className="text-destructive">*</span></Label>
        <Input ref={amountRef} id="amount" name="amount" type="number" step="0.01" min="0.01" defaultValue={defaultAmountDecimal} placeholder="0.00" disabled={isPending} aria-invalid={!!fieldErrors.amount} />
        {fieldErrors.amount?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.amount[0]}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="date">Date <span aria-hidden="true" className="text-destructive">*</span></Label>
        <Input id="date" name="date" type="date" defaultValue={defaultDate} disabled={isPending} aria-invalid={!!fieldErrors.date} />
        {fieldErrors.date?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.date[0]}</p>}
      </div>

      {!isEdit && (
        <div className="rounded-lg border border-border bg-muted/50 p-4">
          <label className="flex cursor-pointer items-center gap-3">
            <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} className="size-4 rounded border-border text-primary focus:ring-ring" />
            <span className="text-sm font-medium text-foreground">Make this a recurring transaction</span>
          </label>

          {isRecurring && (
            <div className="mt-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label>Frequency <span aria-hidden="true" className="text-destructive">*</span></Label>
                <Select value={selectedFrequency} onValueChange={setSelectedFrequency} disabled={isPending}>
                  <SelectTrigger aria-invalid={!!fieldErrors.recurFrequency}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WEEKLY">Weekly</SelectItem>
                    <SelectItem value="FORTNIGHTLY">Fortnightly</SelectItem>
                    <SelectItem value="MONTHLY">Monthly</SelectItem>
                    <SelectItem value="QUARTERLY">Quarterly</SelectItem>
                    <SelectItem value="ANNUALLY">Annually</SelectItem>
                  </SelectContent>
                </Select>
                {fieldErrors.recurFrequency?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.recurFrequency[0]}</p>}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="recurEndsAt">Repeat until (optional)</Label>
                <Input id="recurEndsAt" name="recurEndsAt" type="date" min={todayIso()} disabled={isPending} aria-invalid={!!fieldErrors.recurEndsAt} />
                <p className="text-xs text-muted-foreground">Leave blank to repeat indefinitely.</p>
                {fieldErrors.recurEndsAt?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.recurEndsAt[0]}</p>}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label>Category <span aria-hidden="true" className="text-destructive">*</span></Label>
        <Select value={categoryId} onValueChange={setCategoryId} disabled={isPending}>
          <SelectTrigger aria-invalid={!!fieldErrors.categoryId}><SelectValue placeholder="Select a category…" /></SelectTrigger>
          <SelectContent>
            {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {fieldErrors.categoryId?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.categoryId[0]}</p>}
      </div>

      {showGst && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="gstAmount">GST included (optional)</Label>
          <div className="flex gap-2">
            <Input id="gstAmount" name="gstAmount" type="number" step="0.01" min="0" inputMode="decimal" value={gst} onChange={(e) => setGst(e.target.value)} placeholder="0.00" disabled={isPending} aria-invalid={!!fieldErrors.gstAmount} aria-describedby="gstAmount-hint" />
            <Button type="button" variant="outline" className="min-h-11 shrink-0 border border-border sm:min-h-9" onClick={fillGstFromAmount} disabled={isPending}>
              1/11 of amount
            </Button>
          </div>
          {fieldErrors.gstAmount?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.gstAmount[0]}</p>}
          <p id="gstAmount-hint" className="text-xs text-muted-foreground">From the tax invoice. Leave blank for GST-free purchases.</p>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="description">Description (optional)</Label>
        <Input id="description" name="description" type="text" defaultValue={transaction?.description ?? ''} placeholder="e.g. Weekly groceries" maxLength={500} disabled={isPending} />
        {fieldErrors.description?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.description[0]}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reference">Reference (optional)</Label>
        <Input id="reference" name="reference" type="text" defaultValue={transaction?.reference ?? ''} placeholder="e.g. INV-0042" maxLength={100} disabled={isPending} />
        {fieldErrors.reference?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.reference[0]}</p>}
      </div>

      {showWorkContext && (
        <div className="flex flex-col gap-1.5">
          <Label>Work context (optional)</Label>
          <Select value={workContext} onValueChange={setWorkContext} disabled={isPending}>
            <SelectTrigger aria-invalid={!!fieldErrors.workContext}><SelectValue placeholder="Not specified" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="_none">Not specified</SelectItem>
              {WORK_CONTEXT_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {fieldErrors.workContext?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.workContext[0]}</p>}
        </div>
      )}

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create transaction'}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.push('/finance/transactions')}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
