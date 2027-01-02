import { z } from 'zod'
import { notify } from '~~/server/utils/notify'

const schema = z.object({ userId: z.number().int().positive(), title: z.string().trim().min(1).max(180), serialNumber: z.string().trim().max(100).nullable().optional(), value: z.number().min(0).max(100_000_000).nullable().optional(), notes: z.string().trim().max(5000).nullable().optional() })

export default defineEventHandler(async (event) => {
  const actor = await requireRole(event, ['IT', 'CEO'])
  const input = await parseBody(event, schema)
  const owner = await prisma.user.findFirst({ where: { id: input.userId, isActive: true } })
  if (!owner) fail(404, 'not_found')
  const item = await prisma.custodyItem.create({ data: { ...input, assignedById: actor.id }, include: { user: { select: { id: true, name: true, position: true } }, assignedBy: { select: { id: true, name: true } } } })
  await audit(actor.id, 'custody_assigned', 'custody', item.id, { userId: item.userId, title: item.title })
  const payload = { item: item.title, name: item.user.name, by: actor.name }
  await notify([item.userId], 'custody_assigned', payload, '/custody')
  const hrUsers = await prisma.user.findMany({ where: { role: 'HR', isActive: true, id: { notIn: [item.userId, actor.id] } }, select: { id: true } })
  await notify(hrUsers.map(user => user.id), 'custody_assigned', payload, '/custody')
  return item
})
