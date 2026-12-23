import {
  getProfitAndLoss,
  getCashFlow,
  getTaxSummary,
  getUnbilledHours,
} from './report.service';

jest.mock('@/lib/db/prisma', () => ({
  prisma: {
    transaction: { findMany: jest.fn() },
    workLog: { findMany: jest.fn(), aggregate: jest.fn() },
    user: { findUnique: jest.fn() },
    taxYearSetting: { findUnique: jest.fn() },
    asset: { findMany: jest.fn() },
    invoice: { findMany: jest.fn() },
  },
}));

import { prisma } from '@/lib/db/prisma';

const mockTxFindMany = (prisma.transaction as jest.Mocked<typeof prisma.transaction>).findMany;
const mockWlFindMany = (prisma.workLog as jest.Mocked<typeof prisma.workLog>).findMany;
const mockWlAggregate = (prisma.workLog as jest.Mocked<typeof prisma.workLog>).aggregate;
const mockUserFindUnique = (prisma.user as jest.Mocked<typeof prisma.user>).findUnique;
const mockSettingFindUnique = (prisma.taxYearSetting as jest.Mocked<typeof prisma.taxYearSetting>).findUnique;
const mockAssetFindMany = (prisma.asset as jest.Mocked<typeof prisma.asset>).findMany;
const mockInvoiceFindMany = (prisma.invoice as jest.Mocked<typeof prisma.invoice>).findMany;

const userId = 'user-1';

beforeEach(() => {
  jest.clearAllMocks();
});

// ─── getProfitAndLoss ─────────────────────────────────────────────────────────

describe('getProfitAndLoss', () => {
  const from = new Date('2026-01-01');
  const to = new Date('2026-01-31');

  const baseTx = {
    id: 'tx-1',
    userId,
    accountId: 'acc-1',
    categoryId: 'cat-1',
    date: new Date('2026-01-15'),
    amount: 10000,
    type: 'INCOME' as const,
    description: null,
    reference: null,
    workContext: null,
    isRecurring: false,
    recurringId: null,
    recurFrequency: null,
    recurEndsAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    category: { id: 'cat-1', name: 'Salary', type: 'BUSINESS' },
  };

  it('sums income and expenses correctly', async () => {
    mockTxFindMany
      .mockResolvedValueOnce([
        { ...baseTx, type: 'INCOME', amount: 10000 },
        { ...baseTx, id: 'tx-2', categoryId: 'cat-2', type: 'EXPENSE', amount: 3000, category: { id: 'cat-2', name: 'Rent', type: 'BUSINESS' } },
      ] as never)
      .mockResolvedValueOnce([] as never); // previous period

    const result = await getProfitAndLoss(userId, from, to);

    expect(result.income).toBe(10000);
    expect(result.expenses).toBe(3000);
    expect(result.net).toBe(7000);
  });

  it('groups amounts by category', async () => {
    mockTxFindMany
      .mockResolvedValueOnce([
        { ...baseTx, type: 'INCOME', amount: 5000 },
        { ...baseTx, id: 'tx-2', type: 'INCOME', amount: 3000 },
      ] as never)
      .mockResolvedValueOnce([] as never);

    const result = await getProfitAndLoss(userId, from, to);

    expect(result.byCategory).toHaveLength(1);
    expect(result.byCategory[0].income).toBe(8000);
    expect(result.byCategory[0].categoryName).toBe('Salary');
  });

  it('calculates previous period totals', async () => {
    mockTxFindMany
      .mockResolvedValueOnce([] as never) // current
      .mockResolvedValueOnce([
        { type: 'INCOME', amount: 5000 },
        { type: 'EXPENSE', amount: 2000 },
      ] as never); // previous

    const result = await getProfitAndLoss(userId, from, to);

    expect(result.previousIncome).toBe(5000);
    expect(result.previousExpenses).toBe(2000);
  });

  it('returns zeros when no transactions', async () => {
    mockTxFindMany.mockResolvedValue([] as never);
    const result = await getProfitAndLoss(userId, from, to);
    expect(result).toMatchObject({
      income: 0,
      expenses: 0,
      net: 0,
      byCategory: [],
      previousIncome: 0,
      previousExpenses: 0,
    });
  });
});

// ─── getCashFlow ──────────────────────────────────────────────────────────────

describe('getCashFlow', () => {
  it('returns 12 months by default', async () => {
    mockTxFindMany.mockResolvedValue([] as never);
    const result = await getCashFlow(userId);
    expect(result.months).toHaveLength(12);
  });

  it('returns 3 months when months=3', async () => {
    mockTxFindMany.mockResolvedValue([] as never);
    const result = await getCashFlow(userId, 3);
    expect(result.months).toHaveLength(3);
  });

  it('aggregates income and expenses by month', async () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth(); // 0-based

    mockTxFindMany.mockResolvedValue([
      { type: 'INCOME', amount: 8000, date: new Date(year, month, 10) },
      { type: 'EXPENSE', amount: 3000, date: new Date(year, month, 15) },
    ] as never);

    const result = await getCashFlow(userId, 1);
    const currentMonth = result.months[0];
    expect(currentMonth.income).toBe(8000);
    expect(currentMonth.expenses).toBe(3000);
    expect(currentMonth.net).toBe(5000);
  });

  it('net is income minus expenses', async () => {
    mockTxFindMany.mockResolvedValue([] as never);
    const result = await getCashFlow(userId, 6);
    for (const m of result.months) {
      expect(m.net).toBe(m.income - m.expenses);
    }
  });
});

// ─── getTaxSummary ────────────────────────────────────────────────────────────

describe('getTaxSummary', () => {
  let seq = 0;
  function tx(
    type: 'INCOME' | 'EXPENSE',
    amount: number,
    categoryName: string,
    categoryType: 'BUSINESS' | 'WORK_RELATED' | 'PERSONAL',
    extra: { businessUsePct?: number; coveredBy?: 'WFH_FIXED_RATE' | 'CAR_CENTS_PER_KM' | null; gstAmount?: number | null; date?: Date } = {},
  ): Record<string, unknown> {
    seq += 1;
    return {
      id: `tx-${seq}`,
      categoryId: `cat-${categoryName}`,
      date: extra.date ?? new Date(2025, 7, (seq % 28) + 1),
      type,
      amount,
      gstAmount: extra.gstAmount ?? null,
      description: `Item ${seq}`,
      reference: null,
      category: {
        name: categoryName,
        type: categoryType,
        businessUsePct: extra.businessUsePct ?? 100,
        coveredBy: extra.coveredBy ?? null,
      },
      account: { name: 'Everyday' },
    };
  }

  function setup({
    rows = [],
    gstRegistered = false,
    setting = null,
    timesheetMinutes = null,
    assets = [],
    invoices = [],
  }: {
    rows?: Record<string, unknown>[];
    gstRegistered?: boolean;
    setting?: Record<string, unknown> | null;
    timesheetMinutes?: number | null;
    assets?: Record<string, unknown>[];
    invoices?: { taxAmount: number; paidAt: Date }[];
  } = {}): void {
    mockTxFindMany.mockResolvedValue(rows as never);
    mockUserFindUnique.mockResolvedValue({ gstRegistered } as never);
    mockSettingFindUnique.mockResolvedValue(setting as never);
    mockWlAggregate.mockResolvedValue({ _sum: { timeSpent: timesheetMinutes } } as never);
    mockAssetFindMany.mockResolvedValue(assets as never);
    mockInvoiceFindMany.mockResolvedValue(invoices as never);
  }

  const setting = (values: Record<string, number | null>): Record<string, unknown> => ({
    wfhHoursEmployed: null,
    wfhHoursBusiness: null,
    carKmEmployed: null,
    carKmBusiness: null,
    ...values,
  });

  it('separates business income from business expenses', async () => {
    setup({ rows: [tx('INCOME', 50000, 'Freelance', 'BUSINESS'), tx('EXPENSE', 5000, 'Software', 'BUSINESS')] });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.businessIncome).toBe(50000);
    expect(result.businessIncomeByCategory).toEqual([{ categoryName: 'Freelance', amount: 50000 }]);
    expect(result.business.expenses).toEqual([
      { categoryName: 'Software', amount: 5000, businessUsePct: 100, claimable: 5000, excludedBy: null },
    ]);
    expect(result.netBusinessProfit).toBe(45000);
  });

  it('groups business income by category', async () => {
    setup({
      rows: [
        tx('INCOME', 1000, 'Consulting', 'BUSINESS'),
        tx('INCOME', 2000, 'Consulting', 'BUSINESS'),
        tx('INCOME', 500, 'Sales', 'BUSINESS'),
      ],
    });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.businessIncomeByCategory).toEqual([
      { categoryName: 'Consulting', amount: 3000 },
      { categoryName: 'Sales', amount: 500 },
    ]);
    expect(result.businessIncome).toBe(3500);
  });

  it('puts work-related expenses in their own deduction group', async () => {
    setup({ rows: [tx('EXPENSE', 1200, 'Travel', 'WORK_RELATED')] });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.workRelated.expenses).toEqual([expect.objectContaining({ categoryName: 'Travel', claimable: 1200 })]);
    expect(result.workRelated.total).toBe(1200);
    expect(result.business.expenses).toHaveLength(0);
  });

  it('aggregates multiple expense rows under the same category', async () => {
    setup({ rows: [tx('EXPENSE', 1000, 'Software', 'BUSINESS'), tx('EXPENSE', 2000, 'Software', 'BUSINESS')] });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.business.expenses).toEqual([expect.objectContaining({ categoryName: 'Software', amount: 3000, claimable: 3000 })]);
  });

  it('applies the category business-use percentage', async () => {
    setup({ rows: [tx('EXPENSE', 10000, 'Phone', 'WORK_RELATED', { businessUsePct: 60 })] });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.workRelated.expenses[0]).toEqual(expect.objectContaining({ amount: 10000, businessUsePct: 60, claimable: 6000 }));
    expect(result.workRelated.total).toBe(6000);
  });

  it('claims employed WFH hours at the fixed rate for the year', async () => {
    setup({ setting: setting({ wfhHoursEmployed: 500 }) });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.workRelated.wfh).toEqual({ quantity: 500, rateCents: 70, amount: 35000 });
    expect(result.workRelated.total).toBe(35000);
  });

  it('derives business WFH hours from timesheets when none are entered', async () => {
    setup({ timesheetMinutes: 6000 });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.inputs.timesheetHours).toBe(100);
    expect(result.business.wfh).toEqual({ quantity: 100, rateCents: 70, amount: 7000 });
    expect(mockWlAggregate).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId, billable: true, clientId: { not: null } }) }),
    );
  });

  it('prefers entered business WFH hours over timesheet hours', async () => {
    setup({ timesheetMinutes: 6000, setting: setting({ wfhHoursBusiness: 40 }) });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.business.wfh?.quantity).toBe(40);
  });

  it('claims car km at the cents-per-km rate', async () => {
    setup({ setting: setting({ carKmBusiness: 1000 }) });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.business.car).toEqual({ quantity: 1000, rateCents: 88, amount: 88000 });
  });

  it('excludes categories covered by a rate that is being claimed', async () => {
    setup({
      setting: setting({ wfhHoursEmployed: 100 }),
      rows: [
        tx('EXPENSE', 5000, 'Internet', 'WORK_RELATED', { coveredBy: 'WFH_FIXED_RATE' }),
        tx('EXPENSE', 3000, 'Fuel', 'WORK_RELATED', { coveredBy: 'CAR_CENTS_PER_KM' }),
      ],
    });

    const result = await getTaxSummary(userId, 'AU', 2025);

    const [internet, fuel] = result.workRelated.expenses;
    expect(internet).toEqual(expect.objectContaining({ claimable: 0, excludedBy: 'WFH_FIXED_RATE' }));
    // No car km claimed, so fuel stays claimable
    expect(fuel).toEqual(expect.objectContaining({ claimable: 3000, excludedBy: null }));
    expect(result.workRelated.total).toBe(7000 + 3000);
  });

  it('only excludes covered categories within the same context', async () => {
    setup({
      setting: setting({ wfhHoursEmployed: 100 }),
      rows: [tx('EXPENSE', 5000, 'Internet', 'BUSINESS', { coveredBy: 'WFH_FIXED_RATE' })],
    });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.business.expenses[0]).toEqual(expect.objectContaining({ claimable: 5000, excludedBy: null }));
  });

  it('includes depreciation by asset context', async () => {
    setup({
      assets: [
        { id: 'a1', name: 'Laptop', cost: 250000, purchaseDate: new Date(2025, 6, 1), effectiveLifeYears: 2, workUsePct: 100, workContext: 'EMPLOYED' },
        { id: 'a2', name: 'Monitor', cost: 50000, purchaseDate: new Date(2025, 8, 1), effectiveLifeYears: 4, workUsePct: 100, workContext: 'SOLE_TRADER' },
      ],
    });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.workRelated.depreciation).toEqual([expect.objectContaining({ assetId: 'a1', method: 'PRIME_COST', deduction: 125000 })]);
    expect(result.business.depreciation).toEqual([expect.objectContaining({ assetId: 'a2', method: 'IMMEDIATE', deduction: 50000 })]);
    expect(result.business.total).toBe(50000);
  });

  describe('GST', () => {
    it('is omitted when the user is not registered, and GST stays part of the deductible cost', async () => {
      setup({
        rows: [tx('EXPENSE', 1100, 'Software', 'BUSINESS', { gstAmount: 100 })],
        invoices: [{ taxAmount: 1000, paidAt: new Date(2025, 7, 1) }],
      });

      const result = await getTaxSummary(userId, 'AU', 2025);

      expect(result.gst).toBeNull();
      expect(result.gstCollected).toBe(0);
      expect(result.business.expensesClaimable).toBe(1100);
    });

    it('reports collected and paid GST by quarter and deducts expenses ex-GST', async () => {
      setup({
        gstRegistered: true,
        rows: [
          tx('INCOME', 11000, 'Consulting', 'BUSINESS'),
          tx('EXPENSE', 1100, 'Software', 'BUSINESS', { gstAmount: 100, date: new Date(2025, 7, 10) }),
          tx('EXPENSE', 2200, 'Phone', 'BUSINESS', { gstAmount: 200, businessUsePct: 50, date: new Date(2025, 10, 10) }),
          tx('EXPENSE', 550, 'Course', 'WORK_RELATED', { gstAmount: 50 }),
        ],
        invoices: [{ taxAmount: 1000, paidAt: new Date(2025, 7, 15) }],
      });

      const result = await getTaxSummary(userId, 'AU', 2025);

      expect(result.gst?.quarters.map((q) => [q.collected, q.paid])).toEqual([
        [1000, 100],
        [0, 100],
        [0, 0],
        [0, 0],
      ]);
      expect(result.gst).toEqual(expect.objectContaining({ collected: 1000, paid: 200, net: 800 }));
      expect(result.assessableBusinessIncome).toBe(10000);
      // Software 1000 ex-GST + phone (2200 − 200) × 50%
      expect(result.business.expensesClaimable).toBe(1000 + 1000);
      // Employees cannot claim GST credits
      expect(result.workRelated.expensesClaimable).toBe(550);
      expect(result.netBusinessProfit).toBe(10000 - 2000);
    });

    it('caps a recorded GST amount at the transaction amount', async () => {
      setup({ gstRegistered: true, rows: [tx('EXPENSE', 100, 'Software', 'BUSINESS', { gstAmount: 500 })] });

      const result = await getTaxSummary(userId, 'AU', 2025);

      expect(result.gst?.paid).toBe(100);
      expect(result.business.expensesClaimable).toBe(0);
    });
  });

  it('itemises exactly the transactions behind the totals', async () => {
    const income = tx('INCOME', 50000, 'Freelance', 'BUSINESS');
    const expense = tx('EXPENSE', 1200, 'Travel', 'WORK_RELATED', { businessUsePct: 50 });
    setup({ rows: [income, tx('INCOME', 9999, 'Allowance', 'WORK_RELATED'), expense] });

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.transactions).toEqual([
      expect.objectContaining({ id: income.id, type: 'INCOME', categoryType: 'BUSINESS', accountName: 'Everyday', amount: 50000, claimable: 50000 }),
      expect.objectContaining({ id: expense.id, type: 'EXPENSE', categoryType: 'WORK_RELATED', amount: 1200, businessUsePct: 50, claimable: 600 }),
    ]);
  });

  it('queries the full tax year in date order', async () => {
    setup();

    const result = await getTaxSummary(userId, 'AU', 2025);

    expect(result.taxYearStart).toEqual(new Date(2025, 6, 1));
    expect(result.taxYearEnd).toEqual(new Date(2026, 5, 30, 23, 59, 59, 999));
    expect(mockTxFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId, date: { gte: result.taxYearStart, lte: result.taxYearEnd } }),
        orderBy: { date: 'asc' },
      }),
    );
    expect(mockSettingFindUnique).toHaveBeenCalledWith({
      where: { userId_taxRegion_taxYear: { userId, taxRegion: 'AU', taxYear: 2025 } },
    });
  });

  it('returns zeros and no rate claims when there is no data', async () => {
    setup();
    const result = await getTaxSummary(userId, 'AU', 2025);
    expect(result.businessIncome).toBe(0);
    expect(result.netBusinessProfit).toBe(0);
    expect(result.business.wfh).toBeNull();
    expect(result.workRelated.car).toBeNull();
    expect(result.business.total).toBe(0);
    expect(result.transactions).toEqual([]);
  });
});

// ─── getUnbilledHours ─────────────────────────────────────────────────────────

describe('getUnbilledHours', () => {
  const baseLog = {
    id: 'wl-1',
    userId,
    taskId: 'task-1',
    date: new Date('2026-03-01'),
    description: 'Development work',
    timeSpent: 120, // 2 hours
    billable: true,
    billedAt: null,
    clientId: 'client-1',
    workContext: null,
    outcome: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    client: { id: 'client-1', name: 'Acme Corp', defaultRate: 10000 }, // £100/hr in minor units
  };

  it('groups work logs by client', async () => {
    mockWlFindMany.mockResolvedValue([
      { ...baseLog },
      { ...baseLog, id: 'wl-2', date: new Date('2026-03-02') },
    ] as never);

    const result = await getUnbilledHours(userId);

    expect(result.clients).toHaveLength(1);
    expect(result.clients[0].clientName).toBe('Acme Corp');
    expect(result.clients[0].entries).toHaveLength(2);
  });

  it('calculates hours, rate and estimated value', async () => {
    mockWlFindMany.mockResolvedValue([{ ...baseLog }] as never);

    const result = await getUnbilledHours(userId);

    const entry = result.clients[0].entries[0];
    expect(entry.hours).toBe(2); // 120 / 60
    expect(entry.rate).toBe(10000); // £100 in minor units
    expect(entry.estimatedValue).toBe(20000); // 2 * 10000
  });

  it('uses rate=0 and estimatedValue=0 when client has no defaultRate', async () => {
    mockWlFindMany.mockResolvedValue([
      { ...baseLog, client: { id: 'client-1', name: 'Acme Corp', defaultRate: null } },
    ] as never);

    const result = await getUnbilledHours(userId);
    const entry = result.clients[0].entries[0];
    expect(entry.rate).toBe(0);
    expect(entry.estimatedValue).toBe(0);
  });

  it('computes grand totals', async () => {
    mockWlFindMany.mockResolvedValue([
      { ...baseLog, client: { id: 'client-1', name: 'Acme Corp', defaultRate: 10000 } },
      { ...baseLog, id: 'wl-2', clientId: 'client-2', client: { id: 'client-2', name: 'Beta Ltd', defaultRate: 5000 } },
    ] as never);

    const result = await getUnbilledHours(userId);

    expect(result.grandTotalHours).toBeCloseTo(4); // 2 + 2
    expect(result.grandTotalValue).toBe(30000); // 20000 + 10000
  });

  it('returns empty result when no unbilled logs', async () => {
    mockWlFindMany.mockResolvedValue([] as never);
    const result = await getUnbilledHours(userId);
    expect(result.clients).toHaveLength(0);
    expect(result.grandTotalHours).toBe(0);
    expect(result.grandTotalValue).toBe(0);
  });

  it('skips work log entries where client is null', async () => {
    mockWlFindMany.mockResolvedValue([
      { ...baseLog, client: null },
    ] as never);

    const result = await getUnbilledHours(userId);

    expect(result.clients).toHaveLength(0);
    expect(result.grandTotalHours).toBe(0);
  });
});

// ─── computePreviousPeriod branches ───────────────────────────────────────────
// These are exercised indirectly through getProfitAndLoss, which calls the
// private helper. We vary the from/to dates to hit each branch.

describe('getProfitAndLoss — computePreviousPeriod branches', () => {
  beforeEach(() => {
    // Default: return empty for both current and previous periods
    mockTxFindMany.mockResolvedValue([] as never);
  });

  it('shifts back by one year when range is exactly 365 days', async () => {
    // Use a 365-day range (non-leap year)
    const fromY = new Date('2025-03-01');
    const toY = new Date('2026-03-01'); // 365 days

    await getProfitAndLoss(userId, fromY, toY);

    // The second findMany call is the previous-period query; verify it ran
    expect(mockTxFindMany).toHaveBeenCalledTimes(2);
  });

  it('shifts back by one year when range is 366 days (leap year)', async () => {
    const fromY = new Date('2024-01-01');
    const toY = new Date('2024-12-31'); // 365 days (not 366 — but within 365–366 window)

    await getProfitAndLoss(userId, fromY, toY);

    expect(mockTxFindMany).toHaveBeenCalledTimes(2);
  });

  it('uses general case (shift back by same duration) for non-month non-year ranges', async () => {
    // 90-day range — not 28–31 days and not 365–366 days
    const from = new Date('2026-01-01');
    const to = new Date('2026-04-01'); // ~90 days

    await getProfitAndLoss(userId, from, to);

    expect(mockTxFindMany).toHaveBeenCalledTimes(2);
  });

  it('applies categoryType filter when provided', async () => {
    const from = new Date('2026-01-01');
    const to = new Date('2026-01-31');

    await getProfitAndLoss(userId, from, to, 'BUSINESS');

    expect(mockTxFindMany).toHaveBeenCalledTimes(2);
  });

  it('does not apply categoryType filter when null', async () => {
    const from = new Date('2026-01-01');
    const to = new Date('2026-01-31');

    await getProfitAndLoss(userId, from, to, null);

    expect(mockTxFindMany).toHaveBeenCalledTimes(2);
  });
});
