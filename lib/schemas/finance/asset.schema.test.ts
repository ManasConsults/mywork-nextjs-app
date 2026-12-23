import { assetSchema } from './asset.schema';

const valid = {
  name: 'Laptop',
  cost: 250000,
  purchaseDate: '2025-07-01',
  effectiveLifeYears: 2,
  workUsePct: 80,
  workContext: 'EMPLOYED' as const,
};

describe('assetSchema', () => {
  it('accepts a valid asset and coerces the date', () => {
    const result = assetSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.purchaseDate).toBeInstanceOf(Date);
  });

  it('rejects a blank name, zero cost and zero effective life', () => {
    expect(assetSchema.safeParse({ ...valid, name: '  ' }).success).toBe(false);
    expect(assetSchema.safeParse({ ...valid, cost: 0 }).success).toBe(false);
    expect(assetSchema.safeParse({ ...valid, effectiveLifeYears: 0 }).success).toBe(false);
  });

  it('requires work use between 1 and 100', () => {
    expect(assetSchema.safeParse({ ...valid, workUsePct: 0 }).success).toBe(false);
    expect(assetSchema.safeParse({ ...valid, workUsePct: 101 }).success).toBe(false);
  });

  it('rejects an unknown work context', () => {
    expect(assetSchema.safeParse({ ...valid, workContext: 'PERSONAL' }).success).toBe(false);
  });
});
