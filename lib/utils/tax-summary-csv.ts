import type { TaxTransaction } from '@/lib/services/finance/report.service';

const HEADERS = ['Date', 'Type', 'Category', 'Category Type', 'Description', 'Reference', 'Account'];

const TYPE_LABELS: Record<TaxTransaction['type'], string> = { INCOME: 'Income', EXPENSE: 'Expense' };
const CATEGORY_TYPE_LABELS: Record<TaxTransaction['categoryType'], string> = {
  BUSINESS: 'Business',
  WORK_RELATED: 'Work Related',
};

const EXCLUDED_NOTES: Record<NonNullable<TaxTransaction['excludedBy']>, string> = {
  WFH_FIXED_RATE: 'Covered by WFH fixed rate',
  CAR_CENTS_PER_KM: 'Covered by car cents per km',
};

function escapeCell(value: string): string {
  // Spreadsheets execute cells starting with these as formulas; the accountant opens this file in Excel
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function decimal(minor: number): string {
  return (minor / 100).toFixed(2);
}

/**
 * One row per transaction. Amounts are plain decimals (no symbol, always positive) so they
 * import cleanly into accounting software; the Type column carries the direction.
 */
export function buildTaxSummaryCsv(transactions: TaxTransaction[], currency: string): string {
  const header = [
    ...HEADERS,
    `Amount (${currency})`,
    `GST (${currency})`,
    'Business Use %',
    `Claimable (${currency})`,
    'Note',
  ]
    .map(escapeCell)
    .join(',');
  const rows = transactions.map((tx) =>
    [
      isoDate(tx.date),
      TYPE_LABELS[tx.type],
      tx.categoryName,
      CATEGORY_TYPE_LABELS[tx.categoryType],
      tx.description ?? '',
      tx.reference ?? '',
      tx.accountName,
      decimal(tx.amount),
      decimal(tx.gstAmount),
      String(tx.businessUsePct),
      decimal(tx.claimable),
      tx.excludedBy ? EXCLUDED_NOTES[tx.excludedBy] : '',
    ]
      .map(escapeCell)
      .join(','),
  );
  // BOM so Excel detects UTF-8 instead of mangling non-ASCII descriptions
  return `﻿${[header, ...rows].join('\r\n')}\r\n`;
}
