import { z } from 'zod'
import type { Prisma } from '@prisma/client'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const querySchema = z.object({ from: day.optional(), to: day.optional() })

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const query = parseQuery(event, querySchema)
  if (query.from && query.to && query.from > query.to) fail(400, 'validation_error')

  const items = await prisma.warehouseItem.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, sku: true, unit: true, quantity: true, isActive: true },
  })
  const createdAt: Prisma.DateTimeFilter<'WarehouseMovement'> = {
    ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
    ...(query.to ? { lt: nextDay(query.to) } : {}),
  }
  const where: Prisma.WarehouseMovementWhereInput = {
    ...(actor.role === 'EMPLOYEE' ? { userId: actor.id } : {}),
    ...(query.from || query.to ? { createdAt } : {}),
  }
  const movements = await prisma.warehouseMovement.findMany({
    where,
    include: { item: { select: { id: true, name: true, unit: true } }, user: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 1000,
  })
  return {
    items: items.map(item => ({ ...item, quantity: Number(item.quantity) })),
    movements: movements.map(row => ({ ...row, quantity: Number(row.quantity), createdAt: row.createdAt.toISOString() })),
  }
})

function nextDay(day: string) {
  const date = new Date(`${day}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date
}
