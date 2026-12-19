import { z } from 'zod'
import { addMonths, isValidMonth, monthKey } from '#shared/business/calc'

const schema = z.object({
  fromMonth: z.string().refine(isValidMonth).optional(),
  items: z.array(z.object({ typeId: z.number().int().positive(), amount: z.number().positive().max(1_000_000) })).max(50),
})

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const body = await parseBody(event, schema)
  if (!(await prisma.user.findUnique({ where: { id }, select: { id: true } }))) fail(404, 'not_found')

  const fromMonth = body.fromMonth ?? monthKey(new Date())
  const keys = body.items.map(item => item.typeId)
  if (new Set(keys).size !== keys.length) fail(400, 'validation_error')
  if ((await prisma.allowanceType.count({ where: { id: { in: keys } } })) !== keys.length) fail(400, 'unknown_allowance_type')

  const all = await prisma.employeeAllowance.findMany({ where: { userId: id }, orderBy: { startMonth: 'asc' } })
  const active = all.filter(row => row.startMonth <= fromMonth && (!row.endMonth || row.endMonth >= fromMonth))
  const matched = new Set<number>()
  const close: { id: number, endMonth: string }[] = []
  const remove: number[] = all.filter(row => row.startMonth > fromMonth).map(row => row.id)
  const create: { typeId: number, amount: number }[] = []

  for (const row of active) {
    const desiredIndex = body.items.findIndex(item => item.typeId === row.typeId)
    const desired = desiredIndex < 0 ? null : body.items[desiredIndex]
    if (desired && Number(row.amount) === desired.amount) {
      matched.add(desiredIndex)
      continue
    }
    if (row.startMonth >= fromMonth) remove.push(row.id)
    else close.push({ id: row.id, endMonth: addMonths(fromMonth, -1) })
    if (desired) {
      matched.add(desiredIndex)
      create.push(desired)
    }
  }
  body.items.forEach((item, index) => { if (!matched.has(index)) create.push(item) })

  await prisma.$transaction([
    prisma.employeeAllowance.deleteMany({ where: { id: { in: [...new Set(remove)] } } }),
    ...close.map(item => prisma.employeeAllowance.update({ where: { id: item.id }, data: { endMonth: item.endMonth } })),
    ...create.map(item => prisma.employeeAllowance.create({ data: { userId: id, ...item, startMonth: fromMonth } })),
  ])
  await audit(actor.id, 'employee_allowances_set', 'user', id, { fromMonth, items: body.items })
  return { ok: true }
})
