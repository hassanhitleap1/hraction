import { z } from 'zod'

const schema = z.object({ userId: z.number().int().positive(), title: z.string().trim().min(1).max(180), serialNumber: z.string().trim().max(100).nullable().optional(), value: z.number().min(0).max(100_000_000).nullable().optional(), notes: z.string().trim().max(5000).nullable().optional() })

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const input = await parseBody(event, schema)
  const owner = await prisma.user.findFirst({ where: { id: input.userId, isActive: true } })
  if (!owner) fail(404, 'not_found')
  const item = await prisma.custodyItem.create({ data: { ...input, assignedById: actor.id }, include: { user: { select: { id: true, name: true, position: true } }, assignedBy: { select: { id: true, name: true } } } })
  await audit(actor.id, 'custody_assigned', 'custody', item.id, { userId: item.userId, title: item.title })
  return item
})
