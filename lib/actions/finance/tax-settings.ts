'use server';

import { revalidatePath } from 'next/cache';
import { getServerSession } from 'next-auth';

import { authOptions } from '@/lib/auth/auth';
import { upsertTaxYearSettingSchema } from '@/lib/schemas/finance/tax-settings.schema';
import { upsertTaxYearSetting } from '@/lib/services/finance/tax-settings.service';

type ActionResult =
  | { success: true }
  | { success: false; error: { message: string; fields?: Record<string, string[]> } };

export async function upsertTaxYearSettingAction(input: unknown): Promise<ActionResult> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return { success: false, error: { message: 'You must be signed in.' } };

  const parsed = upsertTaxYearSettingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: { message: 'Validation failed', fields: parsed.error.flatten().fieldErrors as Record<string, string[]> },
    };
  }

  try {
    await upsertTaxYearSetting(userId, parsed.data);
    revalidatePath('/finance/reports');
    return { success: true };
  } catch {
    return { success: false, error: { message: 'Failed to save tax year details.' } };
  }
}
