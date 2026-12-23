import type { CoveredByRate } from '@prisma/client';

import type { DeductionGroup, RateClaim } from '@/lib/services/finance/report.service';
import type { DepreciationMethod } from '@/lib/utils/depreciation';

export const COVERED_BY_LABELS: Record<CoveredByRate, string> = {
  WFH_FIXED_RATE: 'covered by the WFH fixed rate',
  CAR_CENTS_PER_KM: 'covered by the car cents-per-km rate',
};

export const METHOD_LABELS: Record<DepreciationMethod, string> = {
  IMMEDIATE: 'Immediate write-off',
  PRIME_COST: 'Prime cost',
};

export function rateClaimLabel(claim: RateClaim, unit: 'hours' | 'km'): string {
  const quantity = claim.quantity.toLocaleString('en-AU', { maximumFractionDigits: 2 });
  const per = unit === 'hours' ? 'hour' : 'km';
  return `${quantity} ${unit} × ${claim.rateCents}c per ${per}`;
}

export function hasDeductions(group: DeductionGroup): boolean {
  return group.expenses.length > 0 || group.total > 0;
}
