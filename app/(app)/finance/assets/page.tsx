import Link from 'next/link';
import { getServerSession } from 'next-auth';
import type { Metadata } from 'next';

import { authOptions } from '@/lib/auth/auth';
import { getAssets } from '@/lib/services/finance/asset.service';
import { assetDeductionForYear } from '@/lib/utils/depreciation';
import { fromMinorUnit, DEFAULT_CURRENCY } from '@/lib/utils/money';
import { METHOD_LABELS } from '@/lib/utils/tax-summary-labels';
import { DEFAULT_TAX_REGION, currentTaxYear, taxYearLabel } from '@/lib/utils/tax-year';
import { AssetForm } from './_components/AssetForm';
import { DeleteAssetButton } from './_components/DeleteAssetButton';

export const metadata: Metadata = { title: 'MyWork — Assets' };

interface AssetsPageProps {
  searchParams: Promise<{ add?: string; edit?: string }>;
}

export default async function AssetsPage({ searchParams }: AssetsPageProps): Promise<React.JSX.Element> {
  const session = await getServerSession(authOptions);
  const userId = session!.user.id;
  const employmentType = session!.user.employmentType;
  const currency = (session!.user.currency as string) ?? DEFAULT_CURRENCY;

  const [assets, { add, edit }] = await Promise.all([getAssets(userId), searchParams]);

  const showAddForm = add === '1';
  const editing = edit ? assets.find((a) => a.id === edit) : undefined;
  const taxYear = currentTaxYear(DEFAULT_TAX_REGION);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Equipment used for work or business. Depreciation flows into the tax summary.
        </p>
        {!showAddForm && !editing && (
          <Link
            href="/finance/assets?add=1"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:min-h-9"
          >
            New Asset
          </Link>
        )}
      </div>

      {(showAddForm || editing) && (
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-medium text-foreground">{editing ? `Edit ${editing.name}` : 'New Asset'}</h2>
            <Link href="/finance/assets" className="text-sm text-muted-foreground hover:text-foreground">
              Cancel
            </Link>
          </div>
          <AssetForm key={editing?.id ?? 'new'} asset={editing} employmentType={employmentType} />
        </div>
      )}

      {assets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="text-sm text-muted-foreground">No assets yet. Add a laptop, desk or other equipment you use for work.</p>
        </div>
      ) : (
        <ul role="list" className="divide-y divide-border/60 rounded-xl border border-border bg-card">
          {assets.map((asset) => {
            const { method, deduction } = assetDeductionForYear(asset, DEFAULT_TAX_REGION, taxYear);
            return (
              <li key={asset.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{asset.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {asset.workContext === 'SOLE_TRADER' ? 'Business' : 'Work'} · {fromMinorUnit(asset.cost, currency)} ·{' '}
                    {asset.workUsePct}% use · {METHOD_LABELS[method]} · first used{' '}
                    {asset.purchaseDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </p>
                  <p className="text-xs text-foreground">
                    {taxYearLabel(taxYear)} deduction: {fromMinorUnit(deduction, currency)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/finance/assets?edit=${asset.id}`}
                    className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground sm:min-h-8"
                    aria-label={`Edit ${asset.name}`}
                  >
                    Edit
                  </Link>
                  <DeleteAssetButton id={asset.id} name={asset.name} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
