import { z } from 'zod';

export const assetSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200, 'Name must be 200 characters or fewer'),
  cost: z.number().int().positive('Cost must be greater than 0'),
  purchaseDate: z.coerce.date(),
  effectiveLifeYears: z
    .number()
    .positive('Effective life must be greater than 0')
    .max(100, 'Effective life cannot exceed 100 years'),
  workUsePct: z
    .number()
    .int('Work use must be a whole number')
    .min(1, 'Work use must be between 1 and 100')
    .max(100, 'Work use must be between 1 and 100'),
  workContext: z.enum(['EMPLOYED', 'SOLE_TRADER']),
});

export type AssetInput = z.infer<typeof assetSchema>;
