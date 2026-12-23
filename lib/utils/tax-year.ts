import { z } from 'zod';

/**
 * Tax-year utilities for the Finance tax summary report (FR-FIN-16).
 *
 * A tax year is identified by its *starting* calendar year: AU 2025 = 1 Jul 2025 – 30 Jun 2026,
 * labelled "2025–26" as the ATO does.
 */

export const TAX_REGIONS = {
  AU: { label: 'Australia', startMonth: 7, startDay: 1 }, // startMonth is 1–12
} as const;

export type TaxRegion = keyof typeof TAX_REGIONS;

export const TAX_REGION_CODES = Object.keys(TAX_REGIONS) as [TaxRegion, ...TaxRegion[]];

export const DEFAULT_TAX_REGION: TaxRegion = 'AU';

/** How many tax years (current + previous) the report lets the user pick from. */
export const TAX_YEAR_OPTION_COUNT = 5;

export function getTaxYearStart(region: TaxRegion, year: number): Date {
  const { startMonth, startDay } = TAX_REGIONS[region];
  return new Date(year, startMonth - 1, startDay);
}

export function currentTaxYear(region: TaxRegion, now: Date = new Date()): number {
  const year = now.getFullYear();
  return now >= getTaxYearStart(region, year) ? year : year - 1;
}

export function taxYearLabel(year: number): string {
  return `${year}–${String(year + 1).slice(-2)}`;
}

/** Newest first, starting at the tax year that contains `now`. */
export function taxYearOptions(region: TaxRegion, now: Date = new Date()): number[] {
  const current = currentTaxYear(region, now);
  return Array.from({ length: TAX_YEAR_OPTION_COUNT }, (_, i) => current - i);
}

// ─── ATO rates ────────────────────────────────────────────────────────────────

export interface TaxYearRates {
  wfhCentsPerHour: number;
  carCentsPerKm: number;
  /** Business assets costing less than this (minor units) are written off immediately; null = no limit. */
  instantWriteOffLimit: number | null;
  /** True when a rate is not yet published by the ATO and was carried forward. */
  provisional: boolean;
}

/** Employees deduct a work asset costing $300 or less in full in the year it is bought. */
export const EMPLOYEE_IMMEDIATE_DEDUCTION_LIMIT = 30_000;

/** The ATO caps cents-per-km claims at 5,000 business km per car per year. */
export const CAR_KM_CAP = 5_000;

// Sources: PCG 2023/1 (WFH), cents-per-km determinations, instant asset write-off pages on ato.gov.au.
// 2021–22 is only here so the oldest selectable year still has a previous-year comparison
// (its 52c WFH rate covered fewer costs than the later fixed rate).
const AU_RATES: Record<number, TaxYearRates> = {
  // Temporary full expensing applied until 30 Jun 2023, so there was no write-off ceiling
  2021: { wfhCentsPerHour: 52, carCentsPerKm: 72, instantWriteOffLimit: null, provisional: false },
  2022: { wfhCentsPerHour: 67, carCentsPerKm: 78, instantWriteOffLimit: null, provisional: false },
  2023: { wfhCentsPerHour: 67, carCentsPerKm: 85, instantWriteOffLimit: 2_000_000, provisional: false },
  2024: { wfhCentsPerHour: 70, carCentsPerKm: 88, instantWriteOffLimit: 2_000_000, provisional: false },
  2025: { wfhCentsPerHour: 70, carCentsPerKm: 88, instantWriteOffLimit: 2_000_000, provisional: false },
  // WFH rate for 2026–27 was unpublished when this was written; 70c carried forward
  2026: { wfhCentsPerHour: 70, carCentsPerKm: 91, instantWriteOffLimit: 2_000_000, provisional: true },
};

const AU_RATE_YEARS = Object.keys(AU_RATES).map(Number);

/**
 * Rates for a tax year. Years outside the table borrow the nearest known year and are marked
 * provisional so the report can say so instead of silently presenting a guess.
 */
export function getTaxYearRates(region: TaxRegion, year: number): TaxYearRates {
  const table = { AU: AU_RATES }[region];
  const known = table[year];
  if (known) return known;
  const nearest = year > Math.max(...AU_RATE_YEARS) ? Math.max(...AU_RATE_YEARS) : Math.min(...AU_RATE_YEARS);
  return { ...table[nearest], provisional: true };
}

// Fixed abbreviations: ICU versions disagree on "Sep" vs "Sept"
const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Quarter boundaries of a tax year, for BAS reporting. */
export function taxYearQuarters(region: TaxRegion, year: number): { label: string; start: Date; end: Date }[] {
  const start = getTaxYearStart(region, year);
  return [0, 1, 2, 3].map((q) => {
    const qStart = new Date(start.getFullYear(), start.getMonth() + q * 3, start.getDate());
    const qEnd = new Date(start.getFullYear(), start.getMonth() + q * 3 + 3, start.getDate() - 1, 23, 59, 59, 999);
    return {
      label: `Q${q + 1} (${MONTH_ABBR[qStart.getMonth()]}–${MONTH_ABBR[qEnd.getMonth()]})`,
      start: qStart,
      end: qEnd,
    };
  });
}

const taxRegionSchema = z.enum(TAX_REGION_CODES).catch(DEFAULT_TAX_REGION);

/**
 * Parse untrusted `taxRegion` / `taxYear` query params. Anything outside the offered years
 * (including legacy "uk-2025" values) falls back to the current tax year.
 */
export function parseTaxParams(
  rawRegion: string | null | undefined,
  rawYear: string | null | undefined,
  now: Date = new Date(),
): { taxRegion: TaxRegion; taxYear: number } {
  const taxRegion = taxRegionSchema.parse(rawRegion);
  const year = Number(rawYear);
  const taxYear = taxYearOptions(taxRegion, now).includes(year) ? year : currentTaxYear(taxRegion, now);
  return { taxRegion, taxYear };
}
