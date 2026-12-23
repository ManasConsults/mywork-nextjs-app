import { upsertTaxYearSettingSchema } from './tax-settings.schema';

const valid = {
  taxRegion: 'AU' as const,
  taxYear: 2025,
  wfhHoursEmployed: 480.5,
  wfhHoursBusiness: null,
  carKmEmployed: 1200,
  carKmBusiness: null,
};

describe('upsertTaxYearSettingSchema', () => {
  it('accepts hours, km and nulls', () => {
    expect(upsertTaxYearSettingSchema.safeParse(valid).success).toBe(true);
  });

  it('caps car km at the ATO limit of 5,000', () => {
    expect(upsertTaxYearSettingSchema.safeParse({ ...valid, carKmBusiness: 5000 }).success).toBe(true);
    expect(upsertTaxYearSettingSchema.safeParse({ ...valid, carKmBusiness: 5001 }).success).toBe(false);
  });

  it('rejects fractional km, negative values and impossible hours', () => {
    expect(upsertTaxYearSettingSchema.safeParse({ ...valid, carKmEmployed: 10.5 }).success).toBe(false);
    expect(upsertTaxYearSettingSchema.safeParse({ ...valid, wfhHoursEmployed: -1 }).success).toBe(false);
    expect(upsertTaxYearSettingSchema.safeParse({ ...valid, wfhHoursEmployed: 9000 }).success).toBe(false);
  });

  it('rejects an unknown region', () => {
    expect(upsertTaxYearSettingSchema.safeParse({ ...valid, taxRegion: 'UK' }).success).toBe(false);
  });
});
