import { z } from 'zod'

/** Body of adding / editing a kind of monthly deduction. */
export const deductionTypeSchema = z.object({
  nameAr: z.string().trim().min(1).max(100),
  nameEn: z.string().trim().min(1).max(100),
  defaultAmount: z.number().min(0).max(1_000_000),
})
