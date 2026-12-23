import {
  EMPLOYEE_IMMEDIATE_DEDUCTION_LIMIT,
  currentTaxYear,
  getTaxYearRates,
  getTaxYearStart,
  type TaxRegion,
} from '@/lib/utils/tax-year';

export interface DepreciableAsset {
  cost: number;
  purchaseDate: Date;
  effectiveLifeYears: number;
  workUsePct: number;
  workContext: 'EMPLOYED' | 'SOLE_TRADER';
}

export type DepreciationMethod = 'IMMEDIATE' | 'PRIME_COST';

export interface AssetDeduction {
  method: DepreciationMethod;
  /** Decline in value for the year before the work-use share is applied. */
  decline: number;
  /** Deductible amount: decline × work-use %. */
  deduction: number;
}

const MS_PER_DAY = 86_400_000;

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function daysInclusive(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / MS_PER_DAY) + 1;
}

function qualifiesForImmediate(asset: DepreciableAsset, region: TaxRegion, purchaseYear: number): boolean {
  if (asset.workContext === 'EMPLOYED') return asset.cost <= EMPLOYEE_IMMEDIATE_DEDUCTION_LIMIT;
  const limit = getTaxYearRates(region, purchaseYear).instantWriteOffLimit;
  return limit === null || asset.cost < limit;
}

/**
 * Deduction for one asset in one tax year.
 *
 * Immediate write-off: full cost in the year the asset was first used. Otherwise prime cost:
 * cost × (days held ÷ 365) ÷ effective life, capped so total decline never exceeds cost.
 * The work-use % reduces the deduction but not the decline, matching how the ATO reduces
 * adjustable value by the full decline regardless of private use.
 */
export function assetDeductionForYear(
  asset: DepreciableAsset,
  region: TaxRegion,
  taxYear: number,
): AssetDeduction {
  const purchaseYear = currentTaxYear(region, asset.purchaseDate);
  const share = (amount: number): number => Math.round((amount * asset.workUsePct) / 100);

  if (qualifiesForImmediate(asset, region, purchaseYear)) {
    const decline = taxYear === purchaseYear ? asset.cost : 0;
    return { method: 'IMMEDIATE', decline, deduction: share(decline) };
  }

  if (taxYear < purchaseYear) return { method: 'PRIME_COST', decline: 0, deduction: 0 };

  const annual = asset.cost / asset.effectiveLifeYears;
  let remaining = asset.cost;
  let decline = 0;
  for (let year = purchaseYear; year <= taxYear; year++) {
    const yearStart = getTaxYearStart(region, year);
    const yearEnd = new Date(getTaxYearStart(region, year + 1).getTime() - MS_PER_DAY);
    const heldFrom = year === purchaseYear ? asset.purchaseDate : yearStart;
    // A leap year has 366 days; capping keeps a full year at exactly one year's decline
    const days = Math.min(daysInclusive(heldFrom, yearEnd), 365);
    decline = Math.min(remaining, Math.round((annual * days) / 365));
    remaining -= decline;
  }

  return { method: 'PRIME_COST', decline, deduction: share(decline) };
}
