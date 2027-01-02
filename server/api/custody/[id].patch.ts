import { z } from 'zod'
import { notify } from '~~/server/utils/notify'

const schema = z.object({ action: z.literal('return') })

export default defineEventHandler(async (event) => {
  const actor = await requireRole(event, ['IT', 'CEO'])
  const id = idParam(event)
  await parseBody(event, schema)
  const item = await prisma.custodyItem.findUnique({ where: { id } })
  if (!item) fail(404, 'not_found')
  if (item.returnedAt) return { id, returnedAt: item.returnedAt.toISOString() }
  const returnedAt = new Date()
  await prisma.custodyItem.update({ where: { id }, data: { returnedAt } })
  await audit(actor.id, 'custody_returned', 'custody', id, { userId: item.userId })
  const payload = { item: item.title, by: actor.name }
  await notify([item.userId], 'custody_returned', payload, '/custody')
  const hrUsers = await prisma.user.findMany({ where: { role: 'HR', isActive: true, id: { notIn: [item.userId, actor.id] } }, select: { id: true } })
  await notify(hrUsers.map(user => user.id), 'custody_returned', payload, '/custody')
  return { id, returnedAt: returnedAt.toISOString() }
})
