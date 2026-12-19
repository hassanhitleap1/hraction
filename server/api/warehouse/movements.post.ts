import { z } from 'zod'
import { canManage } from '#shared/business/access'

const schema = z.object({
  itemId: z.number().int().positive(),
  kind: z.enum(['IN', 'OUT']),
  quantity: z.number().positive().max(1_000_000),
  note: z.string().trim().max(500).optional().nullable(),
})

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const input = await parseBody(event, schema)
  if (actor.role === 'EMPLOYEE' && (input.note || '').trim()) fail(403, 'forbidden')
  if (input.kind === 'IN' && !canManage(actor.role)) fail(403, 'forbidden')

  return prisma.$transaction(async (tx) => {
    const item = await tx.warehouseItem.findFirst({ where: { id: input.itemId, isActive: true } })
    if (!item) fail(404, 'not_found')
    const delta = input.kind === 'IN' ? input.quantity : -input.quantity
    const updated = await tx.warehouseItem.updateMany({
      where: { id: item.id, isActive: true, ...(input.kind === 'OUT' ? { quantity: { gte: input.quantity } } : {}) },
      data: { quantity: { increment: delta } },
    })
    if (!updated.count) fail(409, 'insufficient_stock')
    return tx.warehouseMovement.create({
      data: { itemId: item.id, userId: actor.id, kind: input.kind, quantity: input.quantity, note: input.note || null },
      include: { item: { select: { id: true, name: true, unit: true } }, user: { select: { id: true, name: true } } },
    })
  })
})
