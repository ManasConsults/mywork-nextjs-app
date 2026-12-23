import { createTransactionSchema, updateTransactionSchema } from './transaction.schema';

const valid = {
  accountId: '6f1c3a0e-8a2b-4c1d-9e3f-0a1b2c3d4e5f',
  categoryId: '7a2d4b1f-9b3c-4d2e-8f40-1b2c3d4e5f60',
  type: 'EXPENSE' as const,
  amount: 1100,
  date: '2025-08-01',
};

describe('transaction GST amount', () => {
  it('accepts GST up to the amount, and null', () => {
    expect(createTransactionSchema.safeParse({ ...valid, gstAmount: 100 }).success).toBe(true);
    expect(createTransactionSchema.safeParse({ ...valid, gstAmount: 1100 }).success).toBe(true);
    expect(createTransactionSchema.safeParse({ ...valid, gstAmount: null }).success).toBe(true);
  });

  it('rejects GST above the amount on the GST field', () => {
    const result = createTransactionSchema.safeParse({ ...valid, gstAmount: 1101 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.flatten().fieldErrors.gstAmount).toEqual(['GST cannot exceed the amount']);
  });

  it('rejects negative GST', () => {
    expect(createTransactionSchema.safeParse({ ...valid, gstAmount: -1 }).success).toBe(false);
  });

  it('checks GST against the amount on update', () => {
    expect(updateTransactionSchema.safeParse({ amount: 500, gstAmount: 600 }).success).toBe(false);
    expect(updateTransactionSchema.safeParse({ gstAmount: 600 }).success).toBe(true);
  });
});
