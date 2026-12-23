import type { Asset } from '@prisma/client';

import { prisma } from '@/lib/db/prisma';
import type { AssetInput } from '@/lib/schemas/finance/asset.schema';

export async function getAssets(userId: string): Promise<Asset[]> {
  return prisma.asset.findMany({ where: { userId }, orderBy: { purchaseDate: 'desc' } });
}

export async function createAsset(userId: string, data: AssetInput): Promise<Asset> {
  return prisma.asset.create({ data: { ...data, userId } });
}

export async function updateAsset(userId: string, id: string, data: AssetInput): Promise<Asset | null> {
  const existing = await prisma.asset.findFirst({ where: { id, userId } });
  if (!existing) return null;
  return prisma.asset.update({ where: { id }, data });
}

export async function deleteAsset(userId: string, id: string): Promise<boolean> {
  const { count } = await prisma.asset.deleteMany({ where: { id, userId } });
  return count > 0;
}
