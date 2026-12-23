import { createAssetAction, updateAssetAction, deleteAssetAction } from './asset';

jest.mock('next-auth', () => ({ getServerSession: jest.fn() }));
jest.mock('@/lib/auth/auth', () => ({ authOptions: {} }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/services/finance/asset.service', () => ({
  createAsset: jest.fn(),
  updateAsset: jest.fn(),
  deleteAsset: jest.fn(),
}));

import { getServerSession } from 'next-auth';
import { revalidatePath } from 'next/cache';
import { createAsset, updateAsset, deleteAsset } from '@/lib/services/finance/asset.service';

const mockSession = getServerSession as jest.MockedFunction<typeof getServerSession>;
const mockCreate = createAsset as jest.MockedFunction<typeof createAsset>;
const mockUpdate = updateAsset as jest.MockedFunction<typeof updateAsset>;
const mockDelete = deleteAsset as jest.MockedFunction<typeof deleteAsset>;

const session = { user: { id: 'user-1' }, expires: '' };
const input = {
  name: 'Laptop',
  cost: 250000,
  purchaseDate: '2025-07-01',
  effectiveLifeYears: 2,
  workUsePct: 100,
  workContext: 'EMPLOYED',
};

beforeEach(() => jest.clearAllMocks());

describe('createAssetAction', () => {
  it('rejects signed-out users', async () => {
    mockSession.mockResolvedValue(null);
    expect(await createAssetAction(input)).toEqual({ success: false, error: { message: 'You must be signed in.' } });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('returns field errors for invalid input', async () => {
    mockSession.mockResolvedValue(session as never);
    const result = await createAssetAction({ ...input, cost: -5 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.fields?.cost).toBeDefined();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('creates the asset for the signed-in user and revalidates the report', async () => {
    mockSession.mockResolvedValue(session as never);
    mockCreate.mockResolvedValue({} as never);
    expect(await createAssetAction(input)).toEqual({ success: true });
    expect(mockCreate).toHaveBeenCalledWith('user-1', expect.objectContaining({ name: 'Laptop', purchaseDate: new Date('2025-07-01') }));
    expect(revalidatePath).toHaveBeenCalledWith('/finance/reports');
  });
});

describe('updateAssetAction', () => {
  it('reports a missing asset', async () => {
    mockSession.mockResolvedValue(session as never);
    mockUpdate.mockResolvedValue(null);
    expect(await updateAssetAction('a-1', input)).toEqual({ success: false, error: { message: 'Asset not found.' } });
  });

  it('updates an owned asset', async () => {
    mockSession.mockResolvedValue(session as never);
    mockUpdate.mockResolvedValue({} as never);
    expect(await updateAssetAction('a-1', input)).toEqual({ success: true });
    expect(mockUpdate).toHaveBeenCalledWith('user-1', 'a-1', expect.objectContaining({ workUsePct: 100 }));
  });
});

describe('deleteAssetAction', () => {
  it('rejects signed-out users', async () => {
    mockSession.mockResolvedValue(null);
    expect((await deleteAssetAction('a-1')).success).toBe(false);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('reports a missing asset', async () => {
    mockSession.mockResolvedValue(session as never);
    mockDelete.mockResolvedValue(false);
    expect(await deleteAssetAction('a-1')).toEqual({ success: false, error: { message: 'Asset not found.' } });
  });

  it('deletes an owned asset', async () => {
    mockSession.mockResolvedValue(session as never);
    mockDelete.mockResolvedValue(true);
    expect(await deleteAssetAction('a-1')).toEqual({ success: true });
    expect(mockDelete).toHaveBeenCalledWith('user-1', 'a-1');
  });
});
