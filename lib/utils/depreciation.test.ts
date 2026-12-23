import { assetDeductionForYear, type DepreciableAsset } from './depreciation';

const laptop: DepreciableAsset = {
  cost: 300_000,
  purchaseDate: new Date(2025, 6, 1),
  effectiveLifeYears: 2,
  workUsePct: 100,
  workContext: 'EMPLOYED',
};

describe('assetDeductionForYear', () => {
  describe('employee assets', () => {
    it('deducts an asset costing $300 or less in full in the year first used', () => {
      const asset = { ...laptop, cost: 30_000 };
      expect(assetDeductionForYear(asset, 'AU', 2025)).toEqual({ method: 'IMMEDIATE', decline: 30_000, deduction: 30_000 });
      expect(assetDeductionForYear(asset, 'AU', 2026).deduction).toBe(0);
    });

    it('depreciates an asset over $300 with prime cost', () => {
      const asset = { ...laptop, cost: 30_001 };
      expect(assetDeductionForYear(asset, 'AU', 2025).method).toBe('PRIME_COST');
    });
  });

  describe('business assets', () => {
    const business: DepreciableAsset = { ...laptop, workContext: 'SOLE_TRADER' };

    it('writes off an asset under the instant asset write-off limit immediately', () => {
      expect(assetDeductionForYear({ ...business, cost: 1_999_999 }, 'AU', 2025)).toEqual({
        method: 'IMMEDIATE',
        decline: 1_999_999,
        deduction: 1_999_999,
      });
    });

    it('depreciates an asset at the limit with prime cost', () => {
      expect(assetDeductionForYear({ ...business, cost: 2_000_000 }, 'AU', 2025).method).toBe('PRIME_COST');
    });

    it('has no write-off ceiling under temporary full expensing (2022–23)', () => {
      const asset = { ...business, cost: 10_000_000, purchaseDate: new Date(2022, 9, 1) };
      expect(assetDeductionForYear(asset, 'AU', 2022).method).toBe('IMMEDIATE');
    });
  });

  describe('prime cost', () => {
    it('claims cost ÷ effective life for a full year', () => {
      expect(assetDeductionForYear(laptop, 'AU', 2025)).toEqual({ method: 'PRIME_COST', decline: 150_000, deduction: 150_000 });
    });

    it('prorates the first year by days held', () => {
      // Held 1 Jan – 30 Jun 2026: 181 days
      const asset = { ...laptop, purchaseDate: new Date(2026, 0, 1) };
      expect(assetDeductionForYear(asset, 'AU', 2025).decline).toBe(Math.round((150_000 * 181) / 365));
    });

    it('stops once the full cost has been claimed', () => {
      const asset = { ...laptop, purchaseDate: new Date(2026, 0, 1) };
      const years = [2025, 2026, 2027, 2028].map((y) => assetDeductionForYear(asset, 'AU', y).decline);
      expect(years.reduce((s, d) => s + d, 0)).toBe(300_000);
      expect(years[3]).toBe(0);
    });

    it('applies the work-use percentage to the deduction, not the decline', () => {
      const result = assetDeductionForYear({ ...laptop, workUsePct: 60 }, 'AU', 2025);
      expect(result).toEqual({ method: 'PRIME_COST', decline: 150_000, deduction: 90_000 });
    });

    it('claims nothing before the asset is first used', () => {
      expect(assetDeductionForYear(laptop, 'AU', 2024).deduction).toBe(0);
    });
  });
});
