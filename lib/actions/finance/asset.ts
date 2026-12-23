'use server';

import { revalidatePath } from 'next/cache';
import { getServerSession } from 'next-auth';

import { authOptions } from '@/lib/auth/auth';
import { assetSchema } from '@/lib/schemas/finance/asset.schema';
import { createAsset, deleteAsset, updateAsset } from '@/lib/services/finance/asset.service';

type ActionResult =
  | { success: true }
  | { success: false; error: { message: string; fields?: Record<string, string[]> } };

async function getAuthUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.id ?? null;
}

function revalidate(): void {
  revalidatePath('/finance/assets');
  revalidatePath('/finance/reports');
}

export async function createAssetAction(input: unknown): Promise<ActionResult> {
  const userId = await getAuthUserId();
  if (!userId) return { success: false, error: { message: 'You must be signed in.' } };

  const parsed = assetSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: { message: 'Validation failed', fields: parsed.error.flatten().fieldErrors as Record<string, string[]> },
    };
  }

  try {
    await createAsset(userId, parsed.data);
    revalidate();
    return { success: true };
  } catch {
    return { success: false, error: { message: 'Failed to create asset.' } };
  }
}

export async function updateAssetAction(id: string, input: unknown): Promise<ActionResult> {
  const userId = await getAuthUserId();
  if (!userId) return { success: false, error: { message: 'You must be signed in.' } };

  const parsed = assetSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: { message: 'Validation failed', fields: parsed.error.flatten().fieldErrors as Record<string, string[]> },
    };
  }

  try {
    const asset = await updateAsset(userId, id, parsed.data);
    if (!asset) return { success: false, error: { message: 'Asset not found.' } };
    revalidate();
    return { success: true };
  } catch {
    return { success: false, error: { message: 'Failed to update asset.' } };
  }
}

export async function deleteAssetAction(id: string): Promise<ActionResult> {
  const userId = await getAuthUserId();
  if (!userId) return { success: false, error: { message: 'You must be signed in.' } };

  try {
    const deleted = await deleteAsset(userId, id);
    if (!deleted) return { success: false, error: { message: 'Asset not found.' } };
    revalidate();
    return { success: true };
  } catch {
    return { success: false, error: { message: 'Failed to delete asset.' } };
  }
}
