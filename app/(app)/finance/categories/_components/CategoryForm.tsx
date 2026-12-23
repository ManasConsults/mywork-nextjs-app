'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Category } from '@prisma/client';

import { createCategoryAction, updateCategoryAction } from '@/lib/actions/finance/category';
import { createCategorySchema, updateCategorySchema } from '@/lib/schemas/finance/category.schema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type CategoryType = 'PERSONAL' | 'WORK_RELATED' | 'BUSINESS';

const CATEGORY_TYPE_LABELS: Record<CategoryType, string> = {
  PERSONAL: 'Personal',
  WORK_RELATED: 'Work-Related',
  BUSINESS: 'Business',
};

const COVERED_BY_OPTIONS = [
  { value: 'NONE', label: 'Not covered' },
  { value: 'WFH_FIXED_RATE', label: 'WFH fixed rate (energy, internet, phone, stationery)' },
  { value: 'CAR_CENTS_PER_KM', label: 'Car cents per km (fuel, servicing, rego, insurance)' },
] as const;

type CoveredByOption = (typeof COVERED_BY_OPTIONS)[number]['value'];

interface FieldErrors {
  name?: string[];
  type?: string[];
  colour?: string[];
  businessUsePct?: string[];
  coveredBy?: string[];
}

interface CategoryFormProps {
  category?: Category;
  employmentType: string;
}

export function CategoryForm({
  category,
  employmentType,
}: CategoryFormProps): React.JSX.Element {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rootError, setRootError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [type, setType] = useState(category?.type ?? 'PERSONAL');
  const [coveredBy, setCoveredBy] = useState<CoveredByOption>(category?.coveredBy ?? 'NONE');
  const isTaxRelevant = type !== 'PERSONAL';

  const isEdit = !!category;
  const showBusiness = employmentType !== 'EMPLOYED';
  const visibleTypes: CategoryType[] = showBusiness
    ? ['PERSONAL', 'WORK_RELATED', 'BUSINESS']
    : ['PERSONAL', 'WORK_RELATED'];

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);

    const raw = {
      name: (fd.get('name') as string).trim(),
      type,
      colour: (fd.get('colour') as string).trim() || undefined,
      // Personal spending is never deductible, so its tax settings are reset rather than kept stale
      businessUsePct: isTaxRelevant ? Number(fd.get('businessUsePct')) : 100,
      coveredBy: isTaxRelevant && coveredBy !== 'NONE' ? coveredBy : null,
    };

    if (isEdit) {
      const parsed = updateCategorySchema.safeParse(raw);
      if (!parsed.success) {
        setFieldErrors(parsed.error.flatten().fieldErrors as FieldErrors);
        return;
      }
      setFieldErrors({});
      setRootError(null);

      startTransition(async () => {
        const result = await updateCategoryAction(category.id, parsed.data);
        if (!result.success) {
          setRootError(result.error.message);
          if (result.error.fields) setFieldErrors(result.error.fields as FieldErrors);
          return;
        }
        router.push('/finance/categories');
        router.refresh();
      });
    } else {
      const parsed = createCategorySchema.safeParse(raw);
      if (!parsed.success) {
        setFieldErrors(parsed.error.flatten().fieldErrors as FieldErrors);
        return;
      }
      setFieldErrors({});
      setRootError(null);

      startTransition(async () => {
        const result = await createCategoryAction(parsed.data);
        if (!result.success) {
          setRootError(result.error.message);
          if (result.error.fields) setFieldErrors(result.error.fields as FieldErrors);
          return;
        }
        router.push('/finance/categories');
        router.refresh();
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

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="name">Name <span aria-hidden="true" className="text-destructive">*</span></Label>
        <Input id="name" name="name" type="text" defaultValue={category?.name ?? ''} placeholder="e.g. Groceries" required disabled={isPending} aria-invalid={!!fieldErrors.name} />
        {fieldErrors.name?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.name[0]}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Type <span aria-hidden="true" className="text-destructive">*</span></Label>
        <Select value={type} onValueChange={(v) => setType(v as typeof type)} disabled={isPending}>
          <SelectTrigger aria-invalid={!!fieldErrors.type}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {visibleTypes.map((t) => (
              <SelectItem key={t} value={t}>{CATEGORY_TYPE_LABELS[t]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {fieldErrors.type?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.type[0]}</p>}
      </div>

      {isTaxRelevant && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="businessUsePct">Work / business use %</Label>
            <Input id="businessUsePct" name="businessUsePct" type="number" inputMode="numeric" min={0} max={100} step={1} defaultValue={category?.businessUsePct ?? 100} disabled={isPending} aria-invalid={!!fieldErrors.businessUsePct} aria-describedby="businessUsePct-hint" />
            {fieldErrors.businessUsePct?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.businessUsePct[0]}</p>}
            <p id="businessUsePct-hint" className="text-xs text-muted-foreground">Share of each expense that is deductible, e.g. 60 for a phone used 60% for work.</p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Covered by an ATO rate</Label>
            <Select value={coveredBy} onValueChange={(v) => setCoveredBy(v as CoveredByOption)} disabled={isPending}>
              <SelectTrigger aria-invalid={!!fieldErrors.coveredBy} aria-describedby="coveredBy-hint">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COVERED_BY_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p id="coveredBy-hint" className="text-xs text-muted-foreground">When you claim that rate for the year, expenses in this category are left out of the tax summary so they are not claimed twice.</p>
          </div>
        </>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="colour">Colour (optional)</Label>
        <Input id="colour" name="colour" type="text" defaultValue={category?.colour ?? ''} placeholder="e.g. #3b82f6 or teal" maxLength={20} disabled={isPending} aria-invalid={!!fieldErrors.colour} />
        {fieldErrors.colour?.[0] && <p role="alert" className="text-xs text-destructive">{fieldErrors.colour[0]}</p>}
        <p className="text-xs text-muted-foreground">Enter a hex colour code (e.g. #3b82f6) or a CSS colour name.</p>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create category'}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.push('/finance/categories')}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
