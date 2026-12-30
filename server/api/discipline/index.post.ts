import { z } from 'zod'

const schema = z.object({ userId: z.number().int().positive(), kind: z.enum(['WARNING', 'REWARD']), title: z.string().trim().min(1).max(180), reason: z.string().trim().min(1).max(5000), amount: z.number().min(0).max(1_000_000).nullable().optional(), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).nullable().optional() })

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const input = await parseBody(event, schema)
  const owner = await prisma.user.findUnique({ where: { id: input.userId }, select: { id: true } })
  if (!owner) fail(404, 'not_found')
  const row = await prisma.disciplineRecord.create({ data: { ...input, createdById: actor.id }, include: { user: { select: { id: true, name: true, position: true } }, createdBy: { select: { id: true, name: true } } } })
  await audit(actor.id, 'discipline_recorded', 'discipline', row.id, { userId: row.userId, kind: row.kind })
  return { ...row, amount: row.amount === null ? null : Number(row.amount) }
})
