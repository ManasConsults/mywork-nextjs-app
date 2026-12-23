'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { upsertTaxYearSettingAction } from '@/lib/actions/finance/tax-settings';
import type { TaxSummaryResult } from '@/lib/services/finance/report.service';
import { CAR_KM_CAP, type TaxRegion } from '@/lib/utils/tax-year';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type FieldName = 'wfhHoursEmployed' | 'wfhHoursBusiness' | 'carKmEmployed' | 'carKmBusiness';

interface TaxYearInputsFormProps {
  taxRegion: TaxRegion;
  taxYear: number;
  showEmployed: boolean;
  showBusiness: boolean;
  inputs: TaxSummaryResult['inputs'];
  rates: TaxSummaryResult['rates'];
}

function toField(value: number | null): string {
  return value === null ? '' : String(value);
}

function toNumber(value: string): number | null {
  return value.trim() === '' ? null : Number(value);
}

export function TaxYearInputsForm({
  taxRegion,
  taxYear,
  showEmployed,
  showBusiness,
  inputs,
  rates,
}: TaxYearInputsFormProps): React.JSX.Element {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string[]>>>({});
  const [saved, setSaved] = useState(false);
  const [fields, setFields] = useState<Record<FieldName, string>>({
    wfhHoursEmployed: toField(inputs.wfhHoursEmployed),
    wfhHoursBusiness: toField(inputs.wfhHoursBusiness),
    carKmEmployed: toField(inputs.carKmEmployed),
    carKmBusiness: toField(inputs.carKmBusiness),
  });

  function handleChange(e: React.ChangeEvent<HTMLInputElement>): void {
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setSaved(false);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    startTransition(async () => {
      const result = await upsertTaxYearSettingAction({
        taxRegion,
        taxYear,
        wfhHoursEmployed: toNumber(fields.wfhHoursEmployed),
        wfhHoursBusiness: toNumber(fields.wfhHoursBusiness),
        carKmEmployed: toNumber(fields.carKmEmployed),
        carKmBusiness: toNumber(fields.carKmBusiness),
      });
      if (!result.success) {
        setError(result.error.message);
        if (result.error.fields) setFieldErrors(result.error.fields);
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  const timesheetHours = inputs.timesheetHours.toLocaleString('en-AU', { maximumFractionDigits: 2 });

  function field(name: FieldName, label: string, opts: { step: string; max?: number; placeholder?: string; hint: string }): React.JSX.Element {
    return (
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={name}>{label}</Label>
        <Input
          id={name}
          name={name}
          type="number"
          inputMode="decimal"
          min="0"
          max={opts.max}
          step={opts.step}
          value={fields[name]}
          onChange={handleChange}
          placeholder={opts.placeholder ?? '0'}
          disabled={isPending}
          aria-invalid={!!fieldErrors[name]}
          aria-describedby={`${name}-hint`}
        />
        <p id={`${name}-hint`} className="text-xs text-muted-foreground">
          {fieldErrors[name]?.[0] ?? opts.hint}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bg-card border-border flex flex-col gap-4 rounded-xl border p-4">
      <div>
        <h3 className="text-base font-medium text-foreground">Tax year details</h3>
        <p className="text-xs text-muted-foreground">
          Working from home at {rates.wfhCentsPerHour}c per hour · car at {rates.carCentsPerKm}c per km
          {rates.provisional && ' (provisional — not yet published by the ATO)'}
        </p>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {showEmployed &&
          field('wfhHoursEmployed', 'WFH hours — day job', {
            step: '0.25',
            hint: 'Total hours worked from home for your employer this year.',
          })}
        {showBusiness &&
          field('wfhHoursBusiness', 'WFH hours — business', {
            step: '0.25',
            placeholder: timesheetHours,
            hint: `Leave blank to use your timesheet hours (${timesheetHours} h). Enter a figure if some of that time was not at home.`,
          })}
        {showEmployed &&
          field('carKmEmployed', 'Car km — day job', {
            step: '1',
            max: CAR_KM_CAP,
            hint: `Work-related km, excluding home-to-work travel. Max ${CAR_KM_CAP.toLocaleString('en-AU')}.`,
          })}
        {showBusiness &&
          field('carKmBusiness', 'Car km — business', {
            step: '1',
            max: CAR_KM_CAP,
            hint: `Business km. Max ${CAR_KM_CAP.toLocaleString('en-AU')}.`,
          })}
      </div>

      <div className="flex items-center justify-end gap-3">
        {saved && <span className="text-xs text-success">Saved</span>}
        <Button type="submit" disabled={isPending} className="min-h-11 sm:min-h-9">
          {isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
