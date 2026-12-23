import { z } from 'zod';

import { CAR_KM_CAP, TAX_REGION_CODES } from '@/lib/utils/tax-year';

// 24 h × 366 days — anything above is a typo, not a claim
const MAX_WFH_HOURS = 8784;

const hours = z
  .number()
  .min(0, 'Hours cannot be negative')
  .max(MAX_WFH_HOURS, 'Hours cannot exceed a full year')
  .nullable();

const km = z
  .number()
  .int('Kilometres must be a whole number')
  .min(0, 'Kilometres cannot be negative')
  .max(CAR_KM_CAP, `The ATO caps cents-per-km claims at ${CAR_KM_CAP.toLocaleString('en-AU')} km`)
  .nullable();

export const upsertTaxYearSettingSchema = z.object({
  taxRegion: z.enum(TAX_REGION_CODES),
  taxYear: z.number().int().min(2000).max(2100),
  wfhHoursEmployed: hours,
  /** Null = use timesheet hours. */
  wfhHoursBusiness: hours,
  carKmEmployed: km,
  carKmBusiness: km,
});

export type UpsertTaxYearSettingInput = z.infer<typeof upsertTaxYearSettingSchema>;
