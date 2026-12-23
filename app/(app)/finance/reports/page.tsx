import { Suspense } from 'react';
import { getServerSession } from 'next-auth';
import type { Metadata } from 'next';
import type { CategoryType } from '@prisma/client';
import { Download } from 'lucide-react';

import { authOptions } from '@/lib/auth/auth';
import {
  getProfitAndLoss,
  getCashFlow,
  getTaxSummary,
  getUnbilledHours,
  type DeductionGroup,
} from '@/lib/services/finance/report.service';
import { fromMinorUnit, DEFAULT_CURRENCY } from '@/lib/utils/money';
import { COVERED_BY_LABELS, METHOD_LABELS, hasDeductions, rateClaimLabel } from '@/lib/utils/tax-summary-labels';
import {
  TAX_REGIONS,
  parseTaxParams,
  taxYearLabel,
  type TaxRegion,
} from '@/lib/utils/tax-year';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ReportFilters } from './_components/ReportFilters';
import { TaxYearInputsForm } from './_components/TaxYearInputsForm';

export const metadata: Metadata = { title: 'MyWork — Reports' };

// ─── Types ────────────────────────────────────────────────────────────────────

type ReportType = 'pnl' | 'cashflow' | 'tax' | 'unbilled';

interface ReportsPageProps {
  searchParams: Promise<{
    type?: string;
    from?: string;
    to?: string;
    categoryType?: string;
    months?: string;
    taxRegion?: string;
    taxYear?: string;
  }>;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const VALID_REPORT_TYPES: ReportType[] = ['pnl', 'cashflow', 'tax', 'unbilled'];
const VALID_CATEGORY_TYPES: CategoryType[] = ['PERSONAL', 'WORK_RELATED', 'BUSINESS'];

function isValidReportType(v: string): v is ReportType {
  return (VALID_REPORT_TYPES as string[]).includes(v);
}

function isValidCategoryType(v: string): v is CategoryType {
  return (VALID_CATEGORY_TYPES as string[]).includes(v);
}

function defaultMonthRange(): { from: Date; to: Date } {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { from, to };
}

function formatMonthLabel(year: number, month: number): string {
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

// ─── Shared sub-components ────────────────────────────────────────────────────

function SummaryCard({
  label,
  value,
  change,
  changeLabel,
  currency = DEFAULT_CURRENCY,
  isExpense = false,
  highlight = false,
}: {
  label: string;
  value: string;
  change?: number;
  changeLabel?: string;
  currency?: string;
  isExpense?: boolean;
  highlight?: boolean;
}): React.JSX.Element {
  const isPositiveChange = (change ?? 0) >= 0;

  return (
    <div
      className={cn(
        'rounded-xl border p-4',
        highlight ? 'border-border bg-primary/5' : 'border-border bg-card',
      )}
    >
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          'mt-1 text-2xl font-bold',
          isExpense ? 'text-red-600 dark:text-red-400' : highlight ? 'text-primary' : 'text-foreground',
        )}
      >
        {value}
      </p>
      {change !== undefined && changeLabel && (
        <p
          className={cn(
            'mt-1 text-xs',
            isPositiveChange ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400',
          )}
        >
          {isPositiveChange ? '+' : ''}
          {fromMinorUnit(change, currency)} {changeLabel}
        </p>
      )}
    </div>
  );
}

function CategoryTypeBadge({ type }: { type: string }): React.JSX.Element {
  const cls: Record<string, string> = {
    PERSONAL: 'bg-accent text-muted-foreground',
    WORK_RELATED: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
    BUSINESS: 'bg-primary/10 text-primary',
  };
  const labels: Record<string, string> = {
    PERSONAL: 'Personal',
    WORK_RELATED: 'Work',
    BUSINESS: 'Business',
  };
  return (
    <span
      className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold', cls[type] ?? cls.PERSONAL)}
    >
      {labels[type] ?? type}
    </span>
  );
}

function EmptyState({ message }: { message: string }): React.JSX.Element {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

// ─── P&L Sub-section ─────────────────────────────────────────────────────────

async function ProfitAndLossReport({
  userId,
  from,
  to,
  categoryType,
  currency,
}: {
  userId: string;
  from: Date;
  to: Date;
  categoryType: CategoryType | null;
  currency: string;
}): Promise<React.JSX.Element> {
  const data = await getProfitAndLoss(userId, from, to, categoryType);

  const incomeChange = data.income - data.previousIncome;
  const netChange = data.net - (data.previousIncome - data.previousExpenses);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard
          label="Total Income"
          value={fromMinorUnit(data.income, currency)}
          change={incomeChange}
          changeLabel="vs previous period"
          currency={currency}
        />
        <SummaryCard
          label="Total Expenses"
          value={fromMinorUnit(data.expenses, currency)}
          isExpense
        />
        <SummaryCard
          label="Net"
          value={fromMinorUnit(data.net, currency)}
          change={netChange}
          changeLabel="vs previous period"
          currency={currency}
          highlight
        />
      </div>

      {data.byCategory.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">
              Breakdown by Category
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border">
              <thead>
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Category
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Type
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Income
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Expenses
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Net
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {data.byCategory.map((row) => (
                  <tr key={row.categoryId} className="hover:bg-accent/40/40">
                    <td className="px-4 py-2.5 text-sm text-foreground">
                      {row.categoryName}
                    </td>
                    <td className="px-4 py-2.5 text-sm">
                      <CategoryTypeBadge type={row.categoryType} />
                    </td>
                    <td className="px-4 py-2.5 text-right text-sm text-green-600 dark:text-green-400">
                      {row.income > 0 ? fromMinorUnit(row.income, currency) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-sm text-red-600 dark:text-red-400">
                      {row.expenses > 0 ? fromMinorUnit(row.expenses, currency) : '—'}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-2.5 text-right text-sm font-medium',
                        row.income - row.expenses >= 0 ? 'text-foreground' : 'text-red-600 dark:text-red-400',
                      )}
                    >
                      {fromMinorUnit(row.income - row.expenses, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <EmptyState message="No transactions found for this period." />
      )}
    </div>
  );
}

// ─── Cash Flow Sub-section ────────────────────────────────────────────────────

async function CashFlowReport({
  userId,
  months,
  currency,
}: {
  userId: string;
  months: number;
  currency: string;
}): Promise<React.JSX.Element> {
  const data = await getCashFlow(userId, months);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">
          Monthly Cash Flow
        </h2>
      </div>
      {data.months.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">
          No data available.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border">
            <thead>
              <tr>
                <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Month
                </th>
                <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Income
                </th>
                <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Expenses
                </th>
                <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Net
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {data.months.map((m) => (
                <tr
                  key={`${m.year}-${m.month}`}
                  className="hover:bg-accent/40/40"
                >
                  <td className="px-4 py-2.5 text-sm text-foreground">
                    {formatMonthLabel(m.year, m.month)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-sm text-green-600 dark:text-green-400">
                    {m.income > 0 ? fromMinorUnit(m.income, currency) : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right text-sm text-red-600 dark:text-red-400">
                    {m.expenses > 0 ? fromMinorUnit(m.expenses, currency) : '—'}
                  </td>
                  <td
                    className={cn(
                      'px-4 py-2.5 text-right text-sm font-semibold',
                      m.net >= 0 ? 'text-primary' : 'text-red-600 dark:text-red-400',
                    )}
                  >
                    {fromMinorUnit(m.net, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Tax Summary Sub-section ──────────────────────────────────────────────────

const TH = 'px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground';
const TD = 'px-4 py-2.5 text-sm';

function TaxTable({
  title,
  head,
  children,
  foot,
}: {
  title: string;
  head: React.ReactNode;
  children: React.ReactNode;
  foot: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-border">
          <thead>
            <tr>{head}</tr>
          </thead>
          <tbody className="divide-y divide-border/60">{children}</tbody>
          <tfoot>
            <tr className="border-t border-border bg-accent/40">{foot}</tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function DeductionsTable({
  title,
  group,
  currency,
}: {
  title: string;
  group: DeductionGroup;
  currency: string;
}): React.JSX.Element {
  const rateRow = (label: string, amount: number): React.JSX.Element => (
    <tr>
      <td className={cn(TD, 'text-foreground')}>{label}</td>
      <td className={cn(TD, 'hidden text-right text-muted-foreground sm:table-cell')}>—</td>
      <td className={cn(TD, 'hidden text-right text-muted-foreground sm:table-cell')}>—</td>
      <td className={cn(TD, 'text-right text-foreground')}>{fromMinorUnit(amount, currency)}</td>
    </tr>
  );

  return (
    <TaxTable
      title={title}
      head={
        <>
          <th className={cn(TH, 'text-left')}>Item</th>
          <th className={cn(TH, 'hidden text-right sm:table-cell')}>Amount</th>
          <th className={cn(TH, 'hidden text-right sm:table-cell')}>Use %</th>
          <th className={cn(TH, 'text-right')}>Claimable</th>
        </>
      }
      foot={
        <>
          <td className={cn(TD, 'font-semibold text-foreground')}>Total</td>
          <td className="hidden sm:table-cell" />
          <td className="hidden sm:table-cell" />
          <td className={cn(TD, 'text-right font-semibold text-foreground')}>{fromMinorUnit(group.total, currency)}</td>
        </>
      }
    >
      {group.expenses.map((row) => (
        <tr key={row.categoryName}>
          <td className={cn(TD, 'text-foreground')}>
            {row.categoryName}
            {row.excludedBy && (
              <span className="block text-xs text-warning">Not claimed: {COVERED_BY_LABELS[row.excludedBy]}</span>
            )}
          </td>
          <td className={cn(TD, 'hidden text-right text-muted-foreground sm:table-cell')}>
            {fromMinorUnit(row.amount, currency)}
          </td>
          <td className={cn(TD, 'hidden text-right text-muted-foreground sm:table-cell')}>{row.businessUsePct}%</td>
          <td className={cn(TD, 'text-right text-foreground')}>{fromMinorUnit(row.claimable, currency)}</td>
        </tr>
      ))}
      {group.wfh && rateRow(`Working from home — ${rateClaimLabel(group.wfh, 'hours')}`, group.wfh.amount)}
      {group.car && rateRow(`Car — ${rateClaimLabel(group.car, 'km')}`, group.car.amount)}
      {group.depreciationTotal > 0 && rateRow('Depreciation (see schedule)', group.depreciationTotal)}
    </TaxTable>
  );
}

async function TaxSummaryReport({
  userId,
  taxRegion,
  taxYear,
  currency,
  employmentType,
}: {
  userId: string;
  taxRegion: TaxRegion;
  taxYear: number;
  currency: string;
  employmentType: string;
}): Promise<React.JSX.Element> {
  const [data, previous] = await Promise.all([
    getTaxSummary(userId, taxRegion, taxYear),
    getTaxSummary(userId, taxRegion, taxYear - 1),
  ]);

  const exportQuery = `taxRegion=${taxRegion}&taxYear=${taxYear}`;
  const vsPrevious = `vs ${taxYearLabel(taxYear - 1)}`;
  const showBusiness = employmentType !== 'EMPLOYED' || hasDeductions(data.business) || data.businessIncome > 0;
  const showEmployed = employmentType !== 'SOLE_TRADER' || hasDeductions(data.workRelated);
  const depreciationRows = [
    ...data.business.depreciation.map((r) => ({ ...r, context: 'Business' })),
    ...data.workRelated.depreciation.map((r) => ({ ...r, context: 'Work' })),
  ];
  const hasData = data.transactions.length > 0 || data.business.total > 0 || data.workRelated.total > 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800/60 dark:bg-amber-900/20">
        <p className="text-sm text-amber-800 dark:text-amber-300">
          <strong>Disclaimer:</strong> This report is for reference only and does not constitute
          financial or tax advice. Please consult a qualified accountant or tax adviser before
          filing your tax return.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {TAX_REGIONS[taxRegion].label} · {taxYearLabel(taxYear)} tax year
        </p>
        {hasData && (
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm" className="border border-border">
              <a href={`/api/finance/reports/tax?format=pdf&${exportQuery}`} download>
                <Download />
                Export PDF
              </a>
            </Button>
            <Button asChild variant="outline" size="sm" className="border border-border">
              <a href={`/api/finance/reports/tax?format=csv&${exportQuery}`} download>
                <Download />
                Export CSV
              </a>
            </Button>
          </div>
        )}
      </div>

      <TaxYearInputsForm
        key={`${taxRegion}-${taxYear}`}
        taxRegion={taxRegion}
        taxYear={taxYear}
        showEmployed={showEmployed}
        showBusiness={showBusiness}
        inputs={data.inputs}
        rates={data.rates}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {showBusiness && (
          <>
            <SummaryCard
              label="Business Income"
              value={fromMinorUnit(data.assessableBusinessIncome, currency)}
              change={data.assessableBusinessIncome - previous.assessableBusinessIncome}
              changeLabel={vsPrevious}
              currency={currency}
            />
            <SummaryCard
              label="Business Deductions"
              value={fromMinorUnit(data.business.total, currency)}
              change={data.business.total - previous.business.total}
              changeLabel={vsPrevious}
              currency={currency}
            />
            <SummaryCard
              label="Net Business Profit"
              value={fromMinorUnit(data.netBusinessProfit, currency)}
              change={data.netBusinessProfit - previous.netBusinessProfit}
              changeLabel={vsPrevious}
              currency={currency}
              highlight
            />
          </>
        )}
        {showEmployed && (
          <SummaryCard
            label="Work-Related Deductions"
            value={fromMinorUnit(data.workRelated.total, currency)}
            change={data.workRelated.total - previous.workRelated.total}
            changeLabel={vsPrevious}
            currency={currency}
          />
        )}
      </div>

      {data.businessIncomeByCategory.length > 0 && (
        <TaxTable
          title="Business Income"
          head={
            <>
              <th className={cn(TH, 'text-left')}>Category</th>
              <th className={cn(TH, 'text-right')}>Amount</th>
            </>
          }
          foot={
            <>
              <td className={cn(TD, 'font-semibold text-foreground')}>Assessable business income</td>
              <td className={cn(TD, 'text-right font-semibold text-success')}>
                {fromMinorUnit(data.assessableBusinessIncome, currency)}
              </td>
            </>
          }
        >
          {data.businessIncomeByCategory.map((row) => (
            <tr key={row.categoryName}>
              <td className={cn(TD, 'text-foreground')}>{row.categoryName}</td>
              <td className={cn(TD, 'text-right text-success')}>{fromMinorUnit(row.amount, currency)}</td>
            </tr>
          ))}
          {data.gstCollected > 0 && (
            <tr>
              <td className={cn(TD, 'text-muted-foreground')}>Less GST collected on paid invoices</td>
              <td className={cn(TD, 'text-right text-muted-foreground')}>-{fromMinorUnit(data.gstCollected, currency)}</td>
            </tr>
          )}
        </TaxTable>
      )}

      {hasDeductions(data.business) && (
        <DeductionsTable title="Business Deductions" group={data.business} currency={currency} />
      )}
      {hasDeductions(data.workRelated) && (
        <DeductionsTable title="Work-Related Deductions" group={data.workRelated} currency={currency} />
      )}

      {depreciationRows.length > 0 && (
        <TaxTable
          title="Depreciation Schedule"
          head={
            <>
              <th className={cn(TH, 'text-left')}>Asset</th>
              <th className={cn(TH, 'hidden text-left sm:table-cell')}>Method</th>
              <th className={cn(TH, 'hidden text-right sm:table-cell')}>Cost</th>
              <th className={cn(TH, 'hidden text-right sm:table-cell')}>Use %</th>
              <th className={cn(TH, 'text-right')}>Deduction</th>
            </>
          }
          foot={
            <>
              <td className={cn(TD, 'font-semibold text-foreground')}>Total depreciation</td>
              <td className="hidden sm:table-cell" colSpan={3} />
              <td className={cn(TD, 'text-right font-semibold text-foreground')}>
                {fromMinorUnit(depreciationRows.reduce((s, r) => s + r.deduction, 0), currency)}
              </td>
            </>
          }
        >
          {depreciationRows.map((row) => (
            <tr key={row.assetId}>
              <td className={cn(TD, 'text-foreground')}>
                {row.name}
                <span className="block text-xs text-muted-foreground">{row.context}</span>
              </td>
              <td className={cn(TD, 'hidden text-muted-foreground sm:table-cell')}>{METHOD_LABELS[row.method]}</td>
              <td className={cn(TD, 'hidden text-right text-muted-foreground sm:table-cell')}>
                {fromMinorUnit(row.cost, currency)}
              </td>
              <td className={cn(TD, 'hidden text-right text-muted-foreground sm:table-cell')}>{row.workUsePct}%</td>
              <td className={cn(TD, 'text-right text-foreground')}>{fromMinorUnit(row.deduction, currency)}</td>
            </tr>
          ))}
        </TaxTable>
      )}

      {data.gst && (
        <TaxTable
          title="GST (BAS)"
          head={
            <>
              <th className={cn(TH, 'text-left')}>Quarter</th>
              <th className={cn(TH, 'text-right')}>1A Collected</th>
              <th className={cn(TH, 'text-right')}>1B Paid</th>
              <th className={cn(TH, 'text-right')}>Net</th>
            </>
          }
          foot={
            <>
              <td className={cn(TD, 'font-semibold text-foreground')}>Year</td>
              <td className={cn(TD, 'text-right font-semibold text-foreground')}>{fromMinorUnit(data.gst.collected, currency)}</td>
              <td className={cn(TD, 'text-right font-semibold text-foreground')}>{fromMinorUnit(data.gst.paid, currency)}</td>
              <td className={cn(TD, 'text-right font-semibold text-foreground')}>{fromMinorUnit(data.gst.net, currency)}</td>
            </>
          }
        >
          {data.gst.quarters.map((q) => (
            <tr key={q.label}>
              <td className={cn(TD, 'whitespace-nowrap text-foreground')}>{q.label}</td>
              <td className={cn(TD, 'text-right text-foreground')}>{fromMinorUnit(q.collected, currency)}</td>
              <td className={cn(TD, 'text-right text-foreground')}>{fromMinorUnit(q.paid, currency)}</td>
              <td className={cn(TD, 'text-right text-foreground')}>{fromMinorUnit(q.net, currency)}</td>
            </tr>
          ))}
        </TaxTable>
      )}

      {!hasData && (
        <EmptyState message="No business or work-related transactions, assets or rate claims found for this tax year." />
      )}
    </div>
  );
}

// ─── Unbilled Hours Sub-section ───────────────────────────────────────────────

async function UnbilledHoursReport({
  userId,
  currency,
}: {
  userId: string;
  currency: string;
}): Promise<React.JSX.Element> {
  const data = await getUnbilledHours(userId);

  if (data.clients.length === 0) {
    return <EmptyState message="No unbilled work logs found." />;
  }

  return (
    <div className="flex flex-col gap-6">
      {data.clients.map((client) => (
        <div
          key={client.clientId}
          className="overflow-hidden rounded-xl border border-border bg-card"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">
              {client.clientName}
            </h2>
            <span className="text-xs text-muted-foreground">
              {client.totalHours.toFixed(2)} hrs &middot; {fromMinorUnit(client.totalValue, currency)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-border">
              <thead>
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Date
                  </th>
                  <th className="min-w-48 px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Description
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Hours
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Rate/hr
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Est. Value
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {client.entries.map((entry) => (
                  <tr key={entry.workLogId} className="hover:bg-accent/40/40">
                    <td className="whitespace-nowrap px-4 py-2.5 text-sm text-muted-foreground">
                      {new Date(entry.date).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-2.5 text-sm text-foreground">
                      {entry.description}
                    </td>
                    <td className="px-4 py-2.5 text-right text-sm text-foreground">
                      {entry.hours.toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-sm text-muted-foreground">
                      {entry.rate > 0 ? fromMinorUnit(entry.rate, currency) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-sm font-medium text-foreground">
                      {entry.rate > 0 ? fromMinorUnit(entry.estimatedValue, currency) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border bg-accent/40">
                  <td
                    colSpan={2}
                    className="px-4 py-2.5 text-sm font-semibold text-foreground"
                  >
                    Client Total
                  </td>
                  <td className="px-4 py-2.5 text-right text-sm font-semibold text-foreground">
                    {client.totalHours.toFixed(2)}
                  </td>
                  <td />
                  <td className="px-4 py-2.5 text-right text-sm font-semibold text-primary">
                    {fromMinorUnit(client.totalValue, currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ))}

      {/* Grand total */}
      <div className="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/5 px-5 py-4">
        <span className="text-sm font-semibold text-foreground">Grand Total</span>
        <div className="flex items-center gap-6">
          <span className="text-sm text-muted-foreground">
            {data.grandTotalHours.toFixed(2)} hrs
          </span>
          <span className="text-base font-bold text-primary">
            {fromMinorUnit(data.grandTotalValue, currency)}
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function ReportsPage({
  searchParams,
}: ReportsPageProps): Promise<React.JSX.Element> {
  const session = await getServerSession(authOptions);
  const userId = session!.user.id;
  const currency = (session!.user.currency as string) ?? DEFAULT_CURRENCY;

  const params = await searchParams;
  const reportType: ReportType =
    params.type && isValidReportType(params.type) ? params.type : 'pnl';

  const categoryType =
    params.categoryType && isValidCategoryType(params.categoryType)
      ? params.categoryType
      : undefined;

  const { from: defaultFrom, to: defaultTo } = defaultMonthRange();
  const from = params.from ? new Date(params.from) : defaultFrom;
  const to = params.to ? new Date(params.to) : defaultTo;
  const months = params.months ? Math.min(12, Math.max(1, parseInt(params.months, 10))) : 12;
  const { taxRegion, taxYear } = parseTaxParams(params.taxRegion, params.taxYear);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6">
        <p className="mt-1 text-sm text-muted-foreground">
          Financial reports and analysis for your accounts.
        </p>
      </div>

      <Suspense>
        <ReportFilters
          type={reportType}
          currentFrom={params.from}
          currentTo={params.to}
          currentCategoryType={params.categoryType}
          currentMonths={params.months}
          currentTaxRegion={taxRegion}
          currentTaxYear={taxYear}
        />
      </Suspense>

      {reportType === 'pnl' && (
        <ProfitAndLossReport
          userId={userId}
          from={from}
          to={to}
          categoryType={categoryType ?? null}
          currency={currency}
        />
      )}
      {reportType === 'cashflow' && (
        <CashFlowReport userId={userId} months={months} currency={currency} />
      )}
      {reportType === 'tax' && (
        <TaxSummaryReport
          userId={userId}
          taxRegion={taxRegion}
          taxYear={taxYear}
          currency={currency}
          employmentType={session!.user.employmentType}
        />
      )}
      {reportType === 'unbilled' && <UnbilledHoursReport userId={userId} currency={currency} />}
    </div>
  );
}
