import type { TaxYearSetting } from '@prisma/client';

import { prisma } from '@/lib/db/prisma';
import type { UpsertTaxYearSettingInput } from '@/lib/schemas/finance/tax-settings.schema';

export async function getTaxYearSetting(
  userId: string,
  taxRegion: string,
  taxYear: number,
): Promise<TaxYearSetting | null> {
  return prisma.taxYearSetting.findUnique({
    where: { userId_taxRegion_taxYear: { userId, taxRegion, taxYear } },
  });
}

export async function upsertTaxYearSetting(
  userId: string,
  data: UpsertTaxYearSettingInput,
): Promise<TaxYearSetting> {
  const { taxRegion, taxYear, ...values } = data;
  return prisma.taxYearSetting.upsert({
    where: { userId_taxRegion_taxYear: { userId, taxRegion, taxYear } },
    create: { userId, taxRegion, taxYear, ...values },
    update: values,
  });
}
