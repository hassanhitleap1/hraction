// Snapshot and record payment of one employee's salary for a specific month.
import { z } from 'zod'
import { isValidMonth } from '#shared/business/calc'

const schema = z.object({ userId: z.number().int().positive(), month: z.string().refine(isValidMonth) })

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const { userId, month } = await parseBody(event, schema)
  const employee = await prisma.user.findFirst({ where: { id: userId, isActive: true } })
  if (!employee) fail(404, 'not_found')
  const calculated = await getSalary(employee, month)

  const payment = await prisma.$transaction(async (tx) => {
    let salary = await tx.salaryRecord.findUnique({
      where: { userId_month: { userId, month } },
      include: { payment: true },
    })
    if (salary?.payment) fail(409, 'payroll_already_paid')
    if (!salary) {
      salary = await tx.salaryRecord.create({
        data: {
          userId,
          month,
          baseSalary: calculated.baseSalary,
          allowances: calculated.allowances,
          advances: calculated.advances,
          deductions: calculated.deductions,
          recurring: calculated.recurring,
          overtimeHours: calculated.overtimeHours,
          overtimeAmount: calculated.overtimeAmount,
          net: calculated.net,
        },
        include: { payment: true },
      })
    }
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
