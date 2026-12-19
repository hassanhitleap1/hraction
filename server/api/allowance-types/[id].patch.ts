import { z } from 'zod'

const schema = z.object({
  nameAr: z.string().trim().min(1).max(100),
  nameEn: z.string().trim().min(1).max(100),
  defaultAmount: z.number().min(0).max(1_000_000),
})

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const body = await parseBody(event, schema)
  if (!(await prisma.allowanceType.findUnique({ where: { id } }))) fail(404, 'not_found')
  await prisma.allowanceType.update({ where: { id }, data: body })
  await audit(actor.id, 'allowance_type_updated', 'allowance_type', id, body)
  return { ok: true }
})
