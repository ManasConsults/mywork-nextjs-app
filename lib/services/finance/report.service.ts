import { prisma } from '@/lib/db/prisma';
import type { CategoryType, CoveredByRate } from '@prisma/client';
import { getTaxYearSetting } from '@/lib/services/finance/tax-settings.service';
import { assetDeductionForYear, type DepreciationMethod } from '@/lib/utils/depreciation';
import {
  getTaxYearRates,
  getTaxYearStart,
  taxYearQuarters,
  type TaxRegion,
  type TaxYearRates,
} from '@/lib/utils/tax-year';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ProfitAndLossResult {
  income: number;
  expenses: number;
  net: number;
  byCategory: {
    categoryId: string;
    categoryName: string;
    categoryType: string;
    income: number;
    expenses: number;
  }[];
  previousIncome: number;
  previousExpenses: number;
}

export interface CashFlowResult {
  months: {
    year: number;
    month: number;
    income: number;
    expenses: number;
    net: number;
  }[];
}

export interface TaxTransaction {
  id: string;
  date: Date;
  type: 'INCOME' | 'EXPENSE';
  categoryName: string;
  categoryType: 'BUSINESS' | 'WORK_RELATED';
  description: string | null;
  reference: string | null;
  accountName: string;
  amount: number;
  /** GST counted for this row: 0 unless a GST-registered user's business expense. */
  gstAmount: number;
  businessUsePct: number;
  /** Deductible share (expenses) or the income amount (income). */
  claimable: number;
  excludedBy: CoveredByRate | null;
}

export interface TaxCategoryRow {
  categoryName: string;
  amount: number;
  businessUsePct: number;
  claimable: number;
  /** Set when a rate-based claim already covers this category, so it is not claimed again. */
  excludedBy: CoveredByRate | null;
}

export interface RateClaim {
  /** Hours (WFH) or kilometres (car). */
  quantity: number;
  rateCents: number;
  amount: number;
}

export interface DepreciationRow {
  assetId: string;
  name: string;
  cost: number;
  purchaseDate: Date;
  workUsePct: number;
  method: DepreciationMethod;
  deduction: number;
}

export interface DeductionGroup {
  expenses: TaxCategoryRow[];
  expensesClaimable: number;
  wfh: RateClaim | null;
  car: RateClaim | null;
  depreciation: DepreciationRow[];
  depreciationTotal: number;
  total: number;
}

export interface GstSummary {
  quarters: { label: string; collected: number; paid: number; net: number }[];
  collected: number;
  paid: number;
  net: number;
}

export interface TaxSummaryResult {
  taxYearStart: Date;
  taxYearEnd: Date;
  rates: TaxYearRates;
  inputs: {
    wfhHoursEmployed: number | null;
    /** Null = timesheet hours are used. */
    wfhHoursBusiness: number | null;
    timesheetHours: number;
    carKmEmployed: number | null;
    carKmBusiness: number | null;
  };
  /** Business income as recorded (GST-inclusive for GST-registered users). */
  businessIncome: number;
  businessIncomeByCategory: { categoryName: string; amount: number }[];
  gstCollected: number;
  assessableBusinessIncome: number;
  business: DeductionGroup;
  workRelated: DeductionGroup;
  netBusinessProfit: number;
  gst: GstSummary | null;
  /** Itemised rows behind the totals above, oldest first. */
  transactions: TaxTransaction[];
}

export interface UnbilledHoursResult {
  clients: {
    clientId: string;
    clientName: string;
    entries: {
      workLogId: string;
      date: Date;
      description: string;
      hours: number;
      rate: number;
      estimatedValue: number;
    }[];
    totalHours: number;
    totalValue: number;
  }[];
  grandTotalHours: number;
  grandTotalValue: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Compute the "previous period" date range for comparison.
 * If the provided range is exactly one calendar month → previous calendar month.
 * Otherwise → shift the same duration backwards.
 */
function computePreviousPeriod(from: Date, to: Date): { prevFrom: Date; prevTo: Date } {
  const rangeMs = to.getTime() - from.getTime();
  const diffDays = Math.round(rangeMs / (1000 * 60 * 60 * 24));

  // Roughly one calendar month (28–31 days)
  if (diffDays >= 28 && diffDays <= 31) {
    const prevFrom = new Date(from);
    prevFrom.setMonth(prevFrom.getMonth() - 1);
    const prevTo = new Date(to);
    prevTo.setMonth(prevTo.getMonth() - 1);
    return { prevFrom, prevTo };
  }

  // Roughly one year
  if (diffDays >= 365 && diffDays <= 366) {
    const prevFrom = new Date(from);
    prevFrom.setFullYear(prevFrom.getFullYear() - 1);
    const prevTo = new Date(to);
    prevTo.setFullYear(prevTo.getFullYear() - 1);
    return { prevFrom, prevTo };
  }

  // General case: shift back by the same duration
  const prevTo = new Date(from.getTime() - 1);
  const prevFrom = new Date(prevTo.getTime() - rangeMs);
  return { prevFrom, prevTo };
}

// ─── FR-FIN-14: Profit & Loss ─────────────────────────────────────────────────

export async function getProfitAndLoss(
  userId: string,
  from: Date,
  to: Date,
  categoryType?: CategoryType | null,
): Promise<ProfitAndLossResult> {
  const categoryFilter = categoryType ? { category: { type: categoryType } } : {};

  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      date: { gte: from, lte: to },
      type: { in: ['INCOME', 'EXPENSE'] },
      ...categoryFilter,
    },
    include: { category: { select: { id: true, name: true, type: true } } },
  });

  // Aggregate totals
  let income = 0;
  let expenses = 0;

  // Group by category
  const categoryMap = new Map<
    string,
    { categoryId: string; categoryName: string; categoryType: string; income: number; expenses: number }
  >();

  for (const tx of transactions) {
    if (tx.type === 'INCOME') {
      income += tx.amount;
    } else if (tx.type === 'EXPENSE') {
      expenses += tx.amount;
    }

    const existing = categoryMap.get(tx.categoryId);
    if (existing) {
      if (tx.type === 'INCOME') existing.income += tx.amount;
      if (tx.type === 'EXPENSE') existing.expenses += tx.amount;
    } else {
      categoryMap.set(tx.categoryId, {
        categoryId: tx.category.id,
        categoryName: tx.category.name,
        categoryType: tx.category.type,
        income: tx.type === 'INCOME' ? tx.amount : 0,
        expenses: tx.type === 'EXPENSE' ? tx.amount : 0,
      });
    }
  }

  // Previous period
  const { prevFrom, prevTo } = computePreviousPeriod(from, to);
  const prevTransactions = await prisma.transaction.findMany({
    where: {
      userId,
      date: { gte: prevFrom, lte: prevTo },
      type: { in: ['INCOME', 'EXPENSE'] },
      ...categoryFilter,
    },
    select: { type: true, amount: true },
  });

  let previousIncome = 0;
  let previousExpenses = 0;
  for (const tx of prevTransactions) {
    if (tx.type === 'INCOME') previousIncome += tx.amount;
    if (tx.type === 'EXPENSE') previousExpenses += tx.amount;
  }

  return {
    income,
    expenses,
    net: income - expenses,
    byCategory: Array.from(categoryMap.values()),
    previousIncome,
    previousExpenses,
  };
}

// ─── FR-FIN-15: Cash Flow ─────────────────────────────────────────────────────

export async function getCashFlow(userId: string, months = 12): Promise<CashFlowResult> {
  const now = new Date();
  // Start of the current month
  const rangeEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  // Start of the first month in range
  const rangeStart = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);

  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      date: { gte: rangeStart, lte: rangeEnd },
      type: { in: ['INCOME', 'EXPENSE'] },
    },
    select: { type: true, amount: true, date: true },
    orderBy: { date: 'asc' },
  });

  // Build a map of year-month → totals
  const monthMap = new Map<string, { year: number; month: number; income: number; expenses: number }>();

  // Pre-populate all months so months with no transactions still appear
  for (let i = 0; i < months; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
    const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
    monthMap.set(key, { year: d.getFullYear(), month: d.getMonth() + 1, income: 0, expenses: 0 });
  }

  for (const tx of transactions) {
    const d = new Date(tx.date);
    const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
    const entry = monthMap.get(key);
    if (entry) {
      if (tx.type === 'INCOME') entry.income += tx.amount;
      if (tx.type === 'EXPENSE') entry.expenses += tx.amount;
    }
  }

  const result = Array.from(monthMap.values()).map((m) => ({
    ...m,
    net: m.income - m.expenses,
  }));

  return { months: result };
}

// ─── FR-FIN-16: Tax Summary ───────────────────────────────────────────────────

function pctOf(amount: number, pct: number): number {
  return Math.round((amount * pct) / 100);
}

function rateClaim(quantity: number, rateCents: number): RateClaim | null {
  return quantity > 0 ? { quantity, rateCents, amount: Math.round(quantity * rateCents) } : null;
}

function isCovered(coveredBy: CoveredByRate | null, wfh: RateClaim | null, car: RateClaim | null): boolean {
  return (coveredBy === 'WFH_FIXED_RATE' && wfh !== null) || (coveredBy === 'CAR_CENTS_PER_KM' && car !== null);
}

type CategoryAccumulator = Map<string, TaxCategoryRow>;

function accumulate(map: CategoryAccumulator, categoryId: string, row: TaxCategoryRow): void {
  const existing = map.get(categoryId);
  if (existing) {
    existing.amount += row.amount;
    existing.claimable += row.claimable;
  } else {
    map.set(categoryId, { ...row });
  }
}

function buildGroup(
  expenses: CategoryAccumulator,
  wfh: RateClaim | null,
  car: RateClaim | null,
  depreciation: DepreciationRow[],
): DeductionGroup {
  const rows = Array.from(expenses.values());
  const expensesClaimable = rows.reduce((s, r) => s + r.claimable, 0);
  const depreciationTotal = depreciation.reduce((s, r) => s + r.deduction, 0);
  return {
    expenses: rows,
    expensesClaimable,
    wfh,
    car,
    depreciation,
    depreciationTotal,
    total: expensesClaimable + (wfh?.amount ?? 0) + (car?.amount ?? 0) + depreciationTotal,
  };
}

export async function getTaxSummary(
  userId: string,
  taxRegion: TaxRegion,
  taxYear: number,
): Promise<TaxSummaryResult> {
  const taxYearStart = getTaxYearStart(taxRegion, taxYear);
  const taxYearEnd = new Date(getTaxYearStart(taxRegion, taxYear + 1).getTime() - 1);
  const inYear = { gte: taxYearStart, lte: taxYearEnd };
  const rates = getTaxYearRates(taxRegion, taxYear);

  const [rows, user, setting, timesheet, assets, paidInvoices] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        userId,
        date: inYear,
        type: { in: ['INCOME', 'EXPENSE'] },
        category: { type: { in: ['BUSINESS', 'WORK_RELATED'] } },
      },
      include: {
        category: { select: { name: true, type: true, businessUsePct: true, coveredBy: true } },
        account: { select: { name: true } },
      },
      orderBy: { date: 'asc' },
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { gstRegistered: true } }),
    getTaxYearSetting(userId, taxRegion, taxYear),
    // Timesheet entries are billable client work logs (see timesheet actions)
    prisma.workLog.aggregate({
      where: { userId, billable: true, clientId: { not: null }, date: inYear },
      _sum: { timeSpent: true },
    }),
    prisma.asset.findMany({ where: { userId, purchaseDate: { lte: taxYearEnd } }, orderBy: { purchaseDate: 'asc' } }),
    prisma.invoice.findMany({
      where: { userId, status: 'PAID', paidAt: inYear },
      select: { taxAmount: true, paidAt: true },
    }),
  ]);

  const gstRegistered = user?.gstRegistered ?? false;
  const timesheetHours = (timesheet._sum.timeSpent ?? 0) / 60;

  const businessWfh = rateClaim(setting?.wfhHoursBusiness ?? timesheetHours, rates.wfhCentsPerHour);
  const employedWfh = rateClaim(setting?.wfhHoursEmployed ?? 0, rates.wfhCentsPerHour);
  const businessCar = rateClaim(setting?.carKmBusiness ?? 0, rates.carCentsPerKm);
  const employedCar = rateClaim(setting?.carKmEmployed ?? 0, rates.carCentsPerKm);

  const quarters = taxYearQuarters(taxRegion, taxYear).map((q) => ({ ...q, collected: 0, paid: 0 }));
  const quarterOf = (date: Date): (typeof quarters)[number] | undefined =>
    quarters.find((q) => date >= q.start && date <= q.end);

  const incomeMap = new Map<string, number>();
  const businessExpenses: CategoryAccumulator = new Map();
  const workRelatedExpenses: CategoryAccumulator = new Map();
  const transactions: TaxTransaction[] = [];

  for (const tx of rows) {
    const { name: categoryName, type: categoryType, businessUsePct, coveredBy } = tx.category;
    const base = {
      id: tx.id,
      date: tx.date,
      type: tx.type as TaxTransaction['type'],
      categoryName,
      categoryType: categoryType as TaxTransaction['categoryType'],
      description: tx.description,
      reference: tx.reference,
      accountName: tx.account.name,
      amount: tx.amount,
    };

    if (categoryType === 'BUSINESS' && tx.type === 'INCOME') {
      incomeMap.set(categoryName, (incomeMap.get(categoryName) ?? 0) + tx.amount);
      transactions.push({ ...base, gstAmount: 0, businessUsePct: 100, claimable: tx.amount, excludedBy: null });
      continue;
    }
    // Work-related income is not part of the tax summary, so it is left out of the itemised list too
    if (tx.type !== 'EXPENSE') continue;

    const isBusiness = categoryType === 'BUSINESS';
    // Employees cannot claim GST credits, and an unregistered business's GST is part of its cost
    const gst = isBusiness && gstRegistered ? Math.min(tx.gstAmount ?? 0, tx.amount) : 0;
    const covered = isBusiness ? isCovered(coveredBy, businessWfh, businessCar) : isCovered(coveredBy, employedWfh, employedCar);
    const excludedBy = covered ? coveredBy : null;
    const claimable = covered ? 0 : pctOf(tx.amount - gst, businessUsePct);

    if (gst > 0) {
      const q = quarterOf(tx.date);
      if (q) q.paid += pctOf(gst, businessUsePct);
    }

    accumulate(isBusiness ? businessExpenses : workRelatedExpenses, tx.categoryId, {
      categoryName,
      amount: tx.amount,
      businessUsePct,
      claimable,
      excludedBy,
    });
    transactions.push({ ...base, gstAmount: gst, businessUsePct, claimable, excludedBy });
  }

  const businessDepreciation: DepreciationRow[] = [];
  const employedDepreciation: DepreciationRow[] = [];
  for (const asset of assets) {
    const { method, deduction } = assetDeductionForYear(asset, taxRegion, taxYear);
    if (deduction === 0) continue;
    (asset.workContext === 'SOLE_TRADER' ? businessDepreciation : employedDepreciation).push({
      assetId: asset.id,
      name: asset.name,
      cost: asset.cost,
      purchaseDate: asset.purchaseDate,
      workUsePct: asset.workUsePct,
      method,
      deduction,
    });
  }

  if (gstRegistered) {
    for (const inv of paidInvoices) {
      const q = inv.paidAt ? quarterOf(inv.paidAt) : undefined;
      if (q) q.collected += inv.taxAmount;
    }
  }

  const businessIncomeByCategory = Array.from(incomeMap.entries()).map(([categoryName, amount]) => ({ categoryName, amount }));
  const businessIncome = businessIncomeByCategory.reduce((s, e) => s + e.amount, 0);
  const gstCollected = quarters.reduce((s, q) => s + q.collected, 0);
  const gstPaid = quarters.reduce((s, q) => s + q.paid, 0);
  // Paid invoices are assumed to be recorded as business income, so their GST is backed out
  const assessableBusinessIncome = businessIncome - gstCollected;

  const business = buildGroup(businessExpenses, businessWfh, businessCar, businessDepreciation);
  const workRelated = buildGroup(workRelatedExpenses, employedWfh, employedCar, employedDepreciation);

  return {
    taxYearStart,
    taxYearEnd,
    rates,
    inputs: {
      wfhHoursEmployed: setting?.wfhHoursEmployed ?? null,
      wfhHoursBusiness: setting?.wfhHoursBusiness ?? null,
      timesheetHours,
      carKmEmployed: setting?.carKmEmployed ?? null,
      carKmBusiness: setting?.carKmBusiness ?? null,
    },
    businessIncome,
    businessIncomeByCategory,
    gstCollected,
    assessableBusinessIncome,
    business,
    workRelated,
    netBusinessProfit: assessableBusinessIncome - business.total,
    gst: gstRegistered
      ? {
          quarters: quarters.map((q) => ({ label: q.label, collected: q.collected, paid: q.paid, net: q.collected - q.paid })),
          collected: gstCollected,
          paid: gstPaid,
          net: gstCollected - gstPaid,
        }
      : null,
    transactions,
  };
}

// ─── FR-FIN-17: Unbilled Hours ────────────────────────────────────────────────

export async function getUnbilledHours(userId: string): Promise<UnbilledHoursResult> {
  const workLogs = await prisma.workLog.findMany({
    where: {
      userId,
      billable: true,
      billedAt: null,
      clientId: { not: null },
    },
    include: {
      client: { select: { id: true, name: true, defaultRate: true } },
    },
    orderBy: { date: 'asc' },
  });

  const clientMap = new Map<
    string,
    {
      clientId: string;
      clientName: string;
      entries: {
        workLogId: string;
        date: Date;
        description: string;
        hours: number;
        rate: number;
        estimatedValue: number;
      }[];
      totalHours: number;
      totalValue: number;
    }
  >();

  for (const log of workLogs) {
    // clientId is guaranteed non-null due to the query filter
    if (!log.client) continue;

    const hours = (log.timeSpent ?? 0) / 60;
    const rate = log.client.defaultRate ?? 0;
    const estimatedValue = Math.round(hours * rate);

    const existing = clientMap.get(log.client.id);
    if (existing) {
      existing.entries.push({
        workLogId: log.id,
        date: log.date,
        description: log.description,
        hours,
        rate,
        estimatedValue,
      });
      existing.totalHours += hours;
      existing.totalValue += estimatedValue;
    } else {
      clientMap.set(log.client.id, {
        clientId: log.client.id,
        clientName: log.client.name,
        entries: [
          {
            workLogId: log.id,
            date: log.date,
            description: log.description,
            hours,
            rate,
            estimatedValue,
          },
        ],
        totalHours: hours,
        totalValue: estimatedValue,
      });
    }
  }

  const clients = Array.from(clientMap.values());
  const grandTotalHours = clients.reduce((sum, c) => sum + c.totalHours, 0);
  const grandTotalValue = clients.reduce((sum, c) => sum + c.totalValue, 0);

  return { clients, grandTotalHours, grandTotalValue };
}
