// Record payment of one employee's saved salary for a specific month.
import { z } from 'zod'
import { isValidMonth } from '#shared/business/calc'

const schema = z.object({ userId: z.number().int().positive(), month: z.string().refine(isValidMonth) })

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const { userId, month } = await parseBody(event, schema)
  const salary = await prisma.salaryRecord.findUnique({ where: { userId_month: { userId, month } } })
  if (!salary) fail(400, 'payroll_not_saved')

  const payment = await prisma.$transaction(async (tx) => {
    const existing = await tx.payrollPayment.findUnique({ where: { salaryRecordId: salary.id } })
    if (existing) fail(409, 'payroll_already_paid')
    const row = await tx.payrollPayment.create({
      data: { salaryRecordId: salary.id, userId, month, amount: -Number(salary.net), paidById: actor.id },
    })
    await tx.auditLog.create({
      data: { actorId: actor.id, action: 'payroll_paid', entity: 'payroll', entityId: salary.id, data: { userId, month, amount: Number(row.amount) } },
    })
    return row
  })

  return { month, userId, amount: Number(payment.amount), paidAt: payment.paidAt }
})
