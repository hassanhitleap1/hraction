// HR / IT set the monthly deductions of an employee from a month on: { items: [{ typeId, amount }], fromMonth }.
// Months before `fromMonth` keep what they had (see planRecurringChange).
import { z } from 'zod'
import { isValidMonth, monthKey } from '#shared/business/calc'
import { planRecurringChange } from '#shared/business/recurring'

const schema = z.object({
  items: z.array(z.object({ typeId: z.number().int().positive(), amount: z.number().positive().max(1_000_000) })).max(50),
  fromMonth: z.string().refine(isValidMonth).optional(),
})

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const body = await parseBody(event, schema)
  const fromMonth = body.fromMonth ?? monthKey(new Date())

  if (!(await prisma.user.findUnique({ where: { id } }))) fail(404, 'not_found')
  const typeIds = body.items.map(i => i.typeId)
  if (new Set(typeIds).size !== typeIds.length) fail(400, 'validation_error')
  if (await prisma.deductionType.count({ where: { id: { in: typeIds } } }) !== typeIds.length) fail(400, 'unknown_deduction_type')

  const rows = (await prisma.recurringDeduction.findMany({ where: { userId: id } }))
    .map(r => ({ id: r.id, typeId: r.typeId, amount: Number(r.amount), startMonth: r.startMonth, endMonth: r.endMonth }))
  const plan = planRecurringChange(rows, body.items, fromMonth)

  await prisma.$transaction([
    prisma.recurringDeduction.deleteMany({ where: { id: { in: plan.remove } } }),
    ...plan.end.map(e => prisma.recurringDeduction.update({ where: { id: e.id }, data: { endMonth: e.endMonth } })),
    ...plan.create.map(c => prisma.recurringDeduction.create({ data: { userId: id, ...c } })),
  ])
  await audit(actor.id, 'recurring_deductions_set', 'user', id, { fromMonth, items: body.items })
  return { ok: true, changes: plan.create.length + plan.end.length + plan.remove.length }
})
