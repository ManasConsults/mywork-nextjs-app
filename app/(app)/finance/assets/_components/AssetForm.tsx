'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Asset } from '@prisma/client';

import { createAssetAction, updateAssetAction } from '@/lib/actions/finance/asset';
import { toMinorUnit } from '@/lib/utils/money';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type WorkContext = 'EMPLOYED' | 'SOLE_TRADER';

interface FieldErrors {
  name?: string[];
  cost?: string[];
  purchaseDate?: string[];
  effectiveLifeYears?: string[];
  workUsePct?: string[];
  workContext?: string[];
}

interface AssetFormProps {
  asset?: Asset;
  employmentType: string;
}

function isoDate(date: Date): string {
  return new Date(date).toISOString().split('T')[0];
}

export function AssetForm({ asset, employmentType }: AssetFormProps): React.JSX.Element {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rootError, setRootError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const defaultContext: WorkContext = employmentType === 'SOLE_TRADER' ? 'SOLE_TRADER' : 'EMPLOYED';
  const [workContext, setWorkContext] = useState<WorkContext>(asset?.workContext ?? defaultContext);

  const isEdit = !!asset;
  const showContext = employmentType === 'BOTH';

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);

    const costDecimal = parseFloat(fd.get('cost') as string);
    if (isNaN(costDecimal) || costDecimal <= 0) {
      setFieldErrors({ cost: ['Cost must be a positive number, e.g. 1499.00'] });
      return;
    }

    const input = {
      name: (fd.get('name') as string).trim(),
      cost: toMinorUnit(costDecimal),
      purchaseDate: fd.get('purchaseDate') as string,
      effectiveLifeYears: Number(fd.get('effectiveLifeYears')),
      workUsePct: Number(fd.get('workUsePct')),
      workContext,
    };

    setFieldErrors({});
    setRootError(null);
    startTransition(async () => {
      const result = isEdit ? await updateAssetAction(asset.id, input) : await createAssetAction(input);
      if (!result.success) {
        setRootError(result.error.message);
        if (result.error.fields) setFieldErrors(result.error.fields as FieldErrors);
        return;
      }
      router.push('/finance/assets');
      router.refresh();
    });
  }

  function error(name: keyof FieldErrors): React.JSX.Element | null {
    const message = fieldErrors[name]?.[0];
    return message ? <p className="text-xs text-destructive">{message}</p> : null;
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {rootError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {rootError}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="name">Name <span aria-hidden="true" className="text-destructive">*</span></Label>
        <Input id="name" name="name" type="text" maxLength={200} defaultValue={asset?.name ?? ''} placeholder="e.g. MacBook Pro" required disabled={isPending} aria-invalid={!!fieldErrors.name} />
        {error('name')}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cost">Cost <span aria-hidden="true" className="text-destructive">*</span></Label>
          <Input id="cost" name="cost" type="number" inputMode="decimal" step="0.01" min="0.01" defaultValue={asset ? (asset.cost / 100).toFixed(2) : ''} placeholder="0.00" required disabled={isPending} aria-invalid={!!fieldErrors.cost} />
          {error('cost')}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="purchaseDate">First used for work <span aria-hidden="true" className="text-destructive">*</span></Label>
          <Input id="purchaseDate" name="purchaseDate" type="date" defaultValue={asset ? isoDate(asset.purchaseDate) : isoDate(new Date())} required disabled={isPending} aria-invalid={!!fieldErrors.purchaseDate} />
          {error('purchaseDate')}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="effectiveLifeYears">Effective life (years) <span aria-hidden="true" className="text-destructive">*</span></Label>
          <Input id="effectiveLifeYears" name="effectiveLifeYears" type="number" inputMode="decimal" step="0.5" min="0.5" max="100" defaultValue={asset?.effectiveLifeYears ?? ''} placeholder="e.g. 2" required disabled={isPending} aria-invalid={!!fieldErrors.effectiveLifeYears} aria-describedby="effectiveLifeYears-hint" />
          {error('effectiveLifeYears')}
          <p id="effectiveLifeYears-hint" className="text-xs text-muted-foreground">From the ATO effective life table, e.g. laptops 2, desktops 4, office furniture 10.</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="workUsePct">Work use % <span aria-hidden="true" className="text-destructive">*</span></Label>
          <Input id="workUsePct" name="workUsePct" type="number" inputMode="numeric" step="1" min="1" max="100" defaultValue={asset?.workUsePct ?? 100} required disabled={isPending} aria-invalid={!!fieldErrors.workUsePct} />
          {error('workUsePct')}
        </div>
      </div>

      {showContext && (
        <div className="flex flex-col gap-1.5">
          <Label>Used for <span aria-hidden="true" className="text-destructive">*</span></Label>
          <Select value={workContext} onValueChange={(v) => setWorkContext(v as WorkContext)} disabled={isPending}>
            <SelectTrigger aria-invalid={!!fieldErrors.workContext}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="EMPLOYED">Day job (work-related)</SelectItem>
              <SelectItem value="SOLE_TRADER">Business</SelectItem>
            </SelectContent>
          </Select>
          {error('workContext')}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Work assets costing $300 or less, and business assets under the instant asset write-off limit, are
        deducted in full in the year first used. Anything else is depreciated with the prime cost method.
      </p>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Add asset'}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.push('/finance/assets')}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
