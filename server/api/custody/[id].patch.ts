import { z } from 'zod'

const schema = z.object({ action: z.literal('return') })

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  await parseBody(event, schema)
  const item = await prisma.custodyItem.findUnique({ where: { id } })
  if (!item) fail(404, 'not_found')
  if (item.returnedAt) return { id, returnedAt: item.returnedAt.toISOString() }
  const returnedAt = new Date()
  await prisma.custodyItem.update({ where: { id }, data: { returnedAt } })
  await audit(actor.id, 'custody_returned', 'custody', id, { userId: item.userId })
  return { id, returnedAt: returnedAt.toISOString() }
})
