import { upsertTaxYearSettingAction } from './tax-settings';

jest.mock('next-auth', () => ({ getServerSession: jest.fn() }));
jest.mock('@/lib/auth/auth', () => ({ authOptions: {} }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/services/finance/tax-settings.service', () => ({ upsertTaxYearSetting: jest.fn() }));

import { getServerSession } from 'next-auth';
import { upsertTaxYearSetting } from '@/lib/services/finance/tax-settings.service';

const mockSession = getServerSession as jest.MockedFunction<typeof getServerSession>;
const mockUpsert = upsertTaxYearSetting as jest.MockedFunction<typeof upsertTaxYearSetting>;

const input = {
  taxRegion: 'AU',
  taxYear: 2025,
  wfhHoursEmployed: 400,
  wfhHoursBusiness: null,
  carKmEmployed: null,
  carKmBusiness: 2000,
};

beforeEach(() => jest.clearAllMocks());

describe('upsertTaxYearSettingAction', () => {
  it('rejects signed-out users', async () => {
    mockSession.mockResolvedValue(null);
    expect((await upsertTaxYearSettingAction(input)).success).toBe(false);
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('returns field errors when car km exceed the ATO cap', async () => {
    mockSession.mockResolvedValue({ user: { id: 'user-1' }, expires: '' } as never);
    const result = await upsertTaxYearSettingAction({ ...input, carKmBusiness: 6000 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.fields?.carKmBusiness).toBeDefined();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('saves the settings for the signed-in user', async () => {
    mockSession.mockResolvedValue({ user: { id: 'user-1' }, expires: '' } as never);
    mockUpsert.mockResolvedValue({} as never);
    expect(await upsertTaxYearSettingAction(input)).toEqual({ success: true });
    expect(mockUpsert).toHaveBeenCalledWith('user-1', input);
  });

  it('returns a generic error when saving fails', async () => {
    mockSession.mockResolvedValue({ user: { id: 'user-1' }, expires: '' } as never);
    mockUpsert.mockRejectedValue(new Error('db down'));
    expect(await upsertTaxYearSettingAction(input)).toEqual({
      success: false,
      error: { message: 'Failed to save tax year details.' },
    });
  });
});
