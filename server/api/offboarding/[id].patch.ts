import { z } from 'zod'

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('checklist'), itemId: z.number().int().positive(), isComplete: z.boolean() }),
  z.object({ action: z.literal('close') }),
])

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const input = await parseBody(event, schema)
  const current = await prisma.offboardingCase.findUnique({ where: { id }, include: { checklist: true } })
  if (!current) fail(404, 'not_found')
  if (current.status !== 'OPEN') fail(409, 'offboarding_closed')
  if (input.action === 'checklist') {
    const item = current.checklist.find(row => row.id === input.itemId)
    if (!item) fail(404, 'not_found')
    await prisma.offboardingChecklistItem.update({ where: { id: input.itemId }, data: { isComplete: input.isComplete, completedAt: input.isComplete ? new Date() : null } })
    await audit(actor.id, 'offboarding_checklist_updated', 'offboarding', id, { itemId: input.itemId, isComplete: input.isComplete })
  }
  else {
    if (current.checklist.some(item => !item.isComplete)) fail(409, 'offboarding_checklist_incomplete')
    await prisma.$transaction([
      prisma.offboardingCase.update({ where: { id }, data: { status: 'CLOSED' } }),
      prisma.user.update({ where: { id: current.userId }, data: { isActive: false } }),
    ])
    await audit(actor.id, 'offboarding_closed', 'offboarding', id, { userId: current.userId })
  }
  return prisma.offboardingCase.findUnique({ where: { id }, include: { user: { select: { id: true, name: true, position: true, isActive: true } }, checklist: { orderBy: { sortOrder: 'asc' } } } })
})
