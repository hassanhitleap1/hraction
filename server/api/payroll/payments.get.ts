// Complete salary-payment history. Directors see only their team; managers see everyone.
import { z } from 'zod'

const schema = z.object({ departmentId: z.coerce.number().int().positive().optional() })

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  if (actor.role === 'EMPLOYEE') fail(403, 'forbidden')
  const q = parseQuery(event, schema)
  const departmentFilter = q.departmentId ? { departmentId: q.departmentId } : {}

  const payments = await prisma.payrollPayment.findMany({
    where: {
      user: { AND: [teamWhere(toOrgPerson(actor)), departmentFilter] },
    },
    include: {
      user: { include: { department: true, branch: true } },
      paidBy: { select: { name: true } },
    },
    orderBy: [{ paidAt: 'desc' }, { id: 'desc' }],
  })

  return {
    rows: payments.map(p => ({
      id: p.id,
      userId: p.userId,
      name: p.user.name,
      department: p.user.department,
      branch: p.user.branch,
      month: p.month,
      amount: Math.abs(Number(p.amount)),
      paidAt: p.paidAt,
      paidBy: p.paidBy?.name ?? null,
    })),
    total: payments.reduce((sum, p) => sum + Math.abs(Number(p.amount)), 0),
  }
})
