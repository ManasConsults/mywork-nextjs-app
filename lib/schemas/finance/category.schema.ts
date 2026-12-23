import { z } from 'zod';

export const createCategorySchema = z.object({
  name: z.string().min(1, 'Name is required').max(100, 'Name must be 100 characters or fewer'),
  type: z.enum(['PERSONAL', 'WORK_RELATED', 'BUSINESS']),
  parentId: z.string().uuid('Invalid parent category').optional(),
  colour: z.string().max(20).optional(),
  businessUsePct: z
    .number()
    .int('Business use must be a whole number')
    .min(0, 'Business use must be between 0 and 100')
    .max(100, 'Business use must be between 0 and 100')
    .optional(),
  coveredBy: z.enum(['WFH_FIXED_RATE', 'CAR_CENTS_PER_KM']).nullable().optional(),
});

export const updateCategorySchema = createCategorySchema.partial();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
