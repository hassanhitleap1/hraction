import { z } from 'zod'

const schema = z.object({
  name: z.string().trim().min(1).max(180),
  sku: z.string().trim().max(80).optional().nullable(),
  unit: z.string().trim().min(1).max(40),
})

export default defineEventHandler(async (event) => {
  await requireManager(event)
  const input = await parseBody(event, schema)
  return prisma.warehouseItem.create({ data: { ...input, sku: input.sku || null } })
})
