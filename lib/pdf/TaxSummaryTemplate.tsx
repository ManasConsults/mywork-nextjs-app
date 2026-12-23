import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';

import type { DeductionGroup, TaxSummaryResult, TaxTransaction } from '@/lib/services/finance/report.service';
import { fromMinorUnit } from '@/lib/utils/money';
import { COVERED_BY_LABELS, METHOD_LABELS, hasDeductions, rateClaimLabel } from '@/lib/utils/tax-summary-labels';

// ─── Types ────────────────────────────────────────────────────────────────────

export type TaxSummaryForPdf = {
  summary: TaxSummaryResult;
  previous: TaxSummaryResult;
  previousTaxYearLabel: string;
  currency: string;
  regionLabel: string;
  taxYearLabel: string;
  user: { name: string | null; businessName: string | null; abn: string | null };
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function sum(rows: { amount: number }[]): number {
  return rows.reduce((s, r) => s + r.amount, 0);
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  page: { fontFamily: 'Helvetica', fontSize: 9, padding: 40, paddingBottom: 60, color: '#111827' },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  businessName: { fontSize: 16, fontFamily: 'Helvetica-Bold', color: '#0d9488' },
  muted: { fontSize: 9, color: '#6b7280', marginTop: 3 },
  title: { fontSize: 18, fontFamily: 'Helvetica-Bold', textAlign: 'right' },
  subtitle: { fontSize: 10, color: '#6b7280', textAlign: 'right', marginTop: 3 },
  disclaimer: { padding: 8, backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 4, fontSize: 8, color: '#92400e', marginBottom: 16 },
  cards: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  card: { flex: 1, padding: 10, borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 4 },
  cardLabel: { fontSize: 7, fontFamily: 'Helvetica-Bold', textTransform: 'uppercase', color: '#6b7280', letterSpacing: 0.5 },
  cardValue: { fontSize: 12, fontFamily: 'Helvetica-Bold', marginTop: 4 },
  cardPrev: { fontSize: 7, color: '#6b7280', marginTop: 3 },
  sectionTitle: { fontSize: 11, fontFamily: 'Helvetica-Bold', marginBottom: 6, marginTop: 6 },
  tableHeader: { flexDirection: 'row', backgroundColor: '#f9fafb', paddingVertical: 5, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  th: { fontSize: 7, fontFamily: 'Helvetica-Bold', textTransform: 'uppercase', color: '#6b7280', letterSpacing: 0.5 },
  row: { flexDirection: 'row', paddingVertical: 4, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  totalRow: { flexDirection: 'row', paddingVertical: 5, paddingHorizontal: 6, backgroundColor: '#f9fafb', marginBottom: 14 },
  bold: { fontFamily: 'Helvetica-Bold' },
  note: { fontSize: 7, color: '#6b7280' },
  colWide: { flex: 3, paddingRight: 6 },
  colDate: { width: 62 },
  colDesc: { flex: 3, paddingRight: 6 },
  colCat: { flex: 2, paddingRight: 6 },
  colPct: { width: 40, textAlign: 'right' },
  colAmount: { width: 68, textAlign: 'right' },
  empty: { fontSize: 9, color: '#6b7280', marginBottom: 14 },
  footer: { position: 'absolute', bottom: 24, left: 40, right: 40, borderTopWidth: 1, borderTopColor: '#e5e7eb', paddingTop: 6, flexDirection: 'row', justifyContent: 'space-between' },
  footerText: { fontSize: 7, color: '#9ca3af' },
});

// ─── Sub-components ───────────────────────────────────────────────────────────

function IncomeTable({ summary, currency }: { summary: TaxSummaryResult; currency: string }): React.JSX.Element | null {
  if (summary.businessIncomeByCategory.length === 0) return null;
  return (
    <View wrap={false}>
      <Text style={styles.sectionTitle}>Business Income</Text>
      <View style={styles.tableHeader}>
        <Text style={[styles.th, styles.colWide]}>Category</Text>
        <Text style={[styles.th, styles.colAmount]}>Amount</Text>
      </View>
      {summary.businessIncomeByCategory.map((r) => (
        <View key={r.categoryName} style={styles.row}>
          <Text style={styles.colWide}>{r.categoryName}</Text>
          <Text style={styles.colAmount}>{fromMinorUnit(r.amount, currency)}</Text>
        </View>
      ))}
      {summary.gstCollected > 0 && (
        <View style={styles.row}>
          <Text style={styles.colWide}>Less GST collected on paid invoices</Text>
          <Text style={styles.colAmount}>-{fromMinorUnit(summary.gstCollected, currency)}</Text>
        </View>
      )}
      <View style={styles.totalRow}>
        <Text style={[styles.colWide, styles.bold]}>Assessable business income</Text>
        <Text style={[styles.colAmount, styles.bold]}>{fromMinorUnit(summary.assessableBusinessIncome, currency)}</Text>
      </View>
    </View>
  );
}

function DeductionTable({
  title,
  group,
  currency,
}: {
  title: string;
  group: DeductionGroup;
  currency: string;
}): React.JSX.Element | null {
  if (!hasDeductions(group)) return null;
  return (
    <View wrap={false}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.tableHeader}>
        <Text style={[styles.th, styles.colWide]}>Item</Text>
        <Text style={[styles.th, styles.colAmount]}>Amount</Text>
        <Text style={[styles.th, styles.colPct]}>Use %</Text>
        <Text style={[styles.th, styles.colAmount]}>Claimable</Text>
      </View>
      {group.expenses.map((r) => (
        <View key={r.categoryName} style={styles.row}>
          <View style={styles.colWide}>
            <Text>{r.categoryName}</Text>
            {r.excludedBy && <Text style={styles.note}>Not claimed: {COVERED_BY_LABELS[r.excludedBy]}</Text>}
          </View>
          <Text style={styles.colAmount}>{fromMinorUnit(r.amount, currency)}</Text>
          <Text style={styles.colPct}>{r.businessUsePct}%</Text>
          <Text style={styles.colAmount}>{fromMinorUnit(r.claimable, currency)}</Text>
        </View>
      ))}
      {group.wfh && (
        <View style={styles.row}>
          <Text style={styles.colWide}>Working from home — {rateClaimLabel(group.wfh, 'hours')}</Text>
          <Text style={styles.colAmount} />
          <Text style={styles.colPct} />
          <Text style={styles.colAmount}>{fromMinorUnit(group.wfh.amount, currency)}</Text>
        </View>
      )}
      {group.car && (
        <View style={styles.row}>
          <Text style={styles.colWide}>Car — {rateClaimLabel(group.car, 'km')}</Text>
          <Text style={styles.colAmount} />
          <Text style={styles.colPct} />
          <Text style={styles.colAmount}>{fromMinorUnit(group.car.amount, currency)}</Text>
        </View>
      )}
      {group.depreciationTotal > 0 && (
        <View style={styles.row}>
          <Text style={styles.colWide}>Depreciation (see schedule)</Text>
          <Text style={styles.colAmount} />
          <Text style={styles.colPct} />
          <Text style={styles.colAmount}>{fromMinorUnit(group.depreciationTotal, currency)}</Text>
        </View>
      )}
      <View style={styles.totalRow}>
        <Text style={[styles.colWide, styles.bold]}>Total</Text>
        <Text style={[styles.colAmount, styles.bold]}>{fromMinorUnit(sum(group.expenses), currency)}</Text>
        <Text style={styles.colPct} />
        <Text style={[styles.colAmount, styles.bold]}>{fromMinorUnit(group.total, currency)}</Text>
      </View>
    </View>
  );
}

function DepreciationSchedule({ summary, currency }: { summary: TaxSummaryResult; currency: string }): React.JSX.Element | null {
  const rows = [
    ...summary.business.depreciation.map((r) => ({ ...r, context: 'Business' })),
    ...summary.workRelated.depreciation.map((r) => ({ ...r, context: 'Work' })),
  ];
  if (rows.length === 0) return null;
  return (
    <View wrap={false}>
      <Text style={styles.sectionTitle}>Depreciation Schedule</Text>
      <View style={styles.tableHeader}>
        <Text style={[styles.th, styles.colDesc]}>Asset</Text>
        <Text style={[styles.th, styles.colDate]}>First used</Text>
        <Text style={[styles.th, styles.colCat]}>Method</Text>
        <Text style={[styles.th, styles.colAmount]}>Cost</Text>
        <Text style={[styles.th, styles.colPct]}>Use %</Text>
        <Text style={[styles.th, styles.colAmount]}>Deduction</Text>
      </View>
      {rows.map((r) => (
        <View key={r.assetId} style={styles.row}>
          <Text style={styles.colDesc}>{r.name} ({r.context})</Text>
          <Text style={styles.colDate}>{fmtDate(r.purchaseDate)}</Text>
          <Text style={styles.colCat}>{METHOD_LABELS[r.method]}</Text>
          <Text style={styles.colAmount}>{fromMinorUnit(r.cost, currency)}</Text>
          <Text style={styles.colPct}>{r.workUsePct}%</Text>
          <Text style={styles.colAmount}>{fromMinorUnit(r.deduction, currency)}</Text>
        </View>
      ))}
      <View style={styles.totalRow}>
        <Text style={[styles.bold, { flex: 1 }]}>Total depreciation</Text>
        <Text style={[styles.colAmount, styles.bold]}>{fromMinorUnit(sum(rows.map((r) => ({ amount: r.deduction }))), currency)}</Text>
      </View>
    </View>
  );
}

function GstTable({ summary, currency }: { summary: TaxSummaryResult; currency: string }): React.JSX.Element | null {
  if (!summary.gst) return null;
  return (
    <View wrap={false}>
      <Text style={styles.sectionTitle}>GST (BAS)</Text>
      <View style={styles.tableHeader}>
        <Text style={[styles.th, styles.colWide]}>Quarter</Text>
        <Text style={[styles.th, styles.colAmount]}>1A Collected</Text>
        <Text style={[styles.th, styles.colAmount]}>1B Paid</Text>
        <Text style={[styles.th, styles.colAmount]}>Net</Text>
      </View>
      {summary.gst.quarters.map((q) => (
        <View key={q.label} style={styles.row}>
          <Text style={styles.colWide}>{q.label}</Text>
          <Text style={styles.colAmount}>{fromMinorUnit(q.collected, currency)}</Text>
          <Text style={styles.colAmount}>{fromMinorUnit(q.paid, currency)}</Text>
          <Text style={styles.colAmount}>{fromMinorUnit(q.net, currency)}</Text>
        </View>
      ))}
      <View style={styles.totalRow}>
        <Text style={[styles.colWide, styles.bold]}>Year</Text>
        <Text style={[styles.colAmount, styles.bold]}>{fromMinorUnit(summary.gst.collected, currency)}</Text>
        <Text style={[styles.colAmount, styles.bold]}>{fromMinorUnit(summary.gst.paid, currency)}</Text>
        <Text style={[styles.colAmount, styles.bold]}>{fromMinorUnit(summary.gst.net, currency)}</Text>
      </View>
    </View>
  );
}

function ItemisedTable({
  title,
  rows,
  currency,
}: {
  title: string;
  rows: TaxTransaction[];
  currency: string;
}): React.JSX.Element {
  return (
    <View>
      <Text style={styles.sectionTitle} minPresenceAhead={40}>{title}</Text>
      {rows.length === 0 ? (
        <Text style={styles.empty}>No transactions.</Text>
      ) : (
        <>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, styles.colDate]}>Date</Text>
            <Text style={[styles.th, styles.colDesc]}>Description</Text>
            <Text style={[styles.th, styles.colCat]}>Category</Text>
            <Text style={[styles.th, styles.colAmount]}>Amount</Text>
            <Text style={[styles.th, styles.colAmount]}>Claimable</Text>
          </View>
          {rows.map((tx) => (
            <View key={tx.id} style={styles.row} wrap={false}>
              <Text style={styles.colDate}>{fmtDate(tx.date)}</Text>
              <Text style={styles.colDesc}>
                {tx.description ?? '—'}
                {tx.reference ? ` (Ref: ${tx.reference})` : ''}
              </Text>
              <Text style={styles.colCat}>{tx.categoryName}</Text>
              <Text style={styles.colAmount}>{fromMinorUnit(tx.amount, currency)}</Text>
              <Text style={styles.colAmount}>{fromMinorUnit(tx.claimable, currency)}</Text>
            </View>
          ))}
          <View style={styles.totalRow} wrap={false}>
            <Text style={[styles.bold, { flex: 1 }]}>Total ({rows.length} transactions)</Text>
            <Text style={[styles.colAmount, styles.bold]}>{fromMinorUnit(sum(rows), currency)}</Text>
            <Text style={[styles.colAmount, styles.bold]}>
              {fromMinorUnit(rows.reduce((s, r) => s + r.claimable, 0), currency)}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export function TaxSummaryTemplate({ data }: { data: TaxSummaryForPdf }): React.JSX.Element {
  const { summary, previous, currency, user } = data;

  const businessIncomeTx = summary.transactions.filter((t) => t.categoryType === 'BUSINESS' && t.type === 'INCOME');
  const businessExpenseTx = summary.transactions.filter((t) => t.categoryType === 'BUSINESS' && t.type === 'EXPENSE');
  const workRelatedTx = summary.transactions.filter((t) => t.categoryType === 'WORK_RELATED');

  const cards = [
    { label: 'Business Income', value: summary.assessableBusinessIncome, prev: previous.assessableBusinessIncome },
    { label: 'Business Deductions', value: summary.business.total, prev: previous.business.total },
    { label: 'Net Business Profit', value: summary.netBusinessProfit, prev: previous.netBusinessProfit },
    { label: 'Work-Related Deductions', value: summary.workRelated.total, prev: previous.workRelated.total },
  ];

  return (
    <Document title={`Tax Summary ${data.taxYearLabel}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.businessName}>{user.businessName ?? user.name ?? 'Tax Summary'}</Text>
            {user.businessName && user.name && <Text style={styles.muted}>{user.name}</Text>}
            {user.abn && <Text style={styles.muted}>ABN: {user.abn}</Text>}
          </View>
          <View>
            <Text style={styles.title}>Tax Summary</Text>
            <Text style={styles.subtitle}>
              {data.regionLabel} · {data.taxYearLabel} tax year
            </Text>
            <Text style={styles.subtitle}>
              {fmtDate(summary.taxYearStart)} – {fmtDate(summary.taxYearEnd)}
            </Text>
          </View>
        </View>

        <Text style={styles.disclaimer}>
          This report is for reference only and does not constitute financial or tax advice.
          Amounts are in {currency}.
          {summary.rates.provisional &&
            ' Some ATO rates for this year were not yet published and are carried forward from the latest known year.'}
        </Text>

        <View style={styles.cards}>
          {cards.map((c) => (
            <View key={c.label} style={styles.card}>
              <Text style={styles.cardLabel}>{c.label}</Text>
              <Text style={styles.cardValue}>{fromMinorUnit(c.value, currency)}</Text>
              <Text style={styles.cardPrev}>
                {data.previousTaxYearLabel}: {fromMinorUnit(c.prev, currency)}
              </Text>
            </View>
          ))}
        </View>

        <IncomeTable summary={summary} currency={currency} />
        <DeductionTable title="Business Deductions" group={summary.business} currency={currency} />
        <DeductionTable title="Work-Related Deductions" group={summary.workRelated} currency={currency} />
        <DepreciationSchedule summary={summary} currency={currency} />
        <GstTable summary={summary} currency={currency} />

        <View break>
          <ItemisedTable title="Business Income — Transactions" rows={businessIncomeTx} currency={currency} />
          <ItemisedTable title="Business Expenses — Transactions" rows={businessExpenseTx} currency={currency} />
          <ItemisedTable title="Work-Related Expenses — Transactions" rows={workRelatedTx} currency={currency} />
        </View>

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>Generated by MyWork on {fmtDate(new Date())}</Text>
          <Text style={styles.footerText} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
