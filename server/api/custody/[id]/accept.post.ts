import { notifyRoles } from '~~/server/utils/notify'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = idParam(event)
  const item = await prisma.custodyItem.findUnique({ where: { id } })
  if (!item || item.userId !== actor.id) fail(404, 'not_found')
  if (item.returnedAt) fail(409, 'custody_already_returned')
  const acceptedAt = item.acceptedAt ?? new Date()
  if (!item.acceptedAt) {
    await prisma.custodyItem.update({ where: { id }, data: { acceptedAt } })
    await audit(actor.id, 'custody_accepted', 'custody', id, {})
    await notifyRoles(['HR'], 'custody_accepted', { item: item.title, name: actor.name }, '/custody')
  }
  return { id, acceptedAt: acceptedAt.toISOString() }
})
