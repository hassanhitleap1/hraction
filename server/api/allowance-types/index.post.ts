import { z } from 'zod'

const schema = z.object({
  nameAr: z.string().trim().min(1).max(100),
  nameEn: z.string().trim().min(1).max(100),
  defaultAmount: z.number().min(0).max(1_000_000),
})

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const body = await parseBody(event, schema)
  const last = await prisma.allowanceType.aggregate({ _max: { sortOrder: true } })
  const type = await prisma.allowanceType.create({ data: { ...body, sortOrder: (last._max.sortOrder ?? 0) + 1 } })
  await audit(actor.id, 'allowance_type_created', 'allowance_type', type.id, body)
  return { id: type.id }
})
