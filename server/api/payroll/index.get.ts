// Salaries of a month — director: his team; HR / IT / CEO: everyone.
// Shows the live calculation and whether HR already generated (saved) the month.
import { z } from 'zod'
import { computeSalaryWithAllowances, isValidMonth, monthKey, sumMoney } from '#shared/business/calc'

const schema = z.object({
  month: z.string().refine(isValidMonth).optional(),
  departmentId: z.coerce.number().int().positive().optional(),
})

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  if (actor.role === 'EMPLOYEE') fail(403, 'forbidden')
  const q = parseQuery(event, schema)
  const month = q.month ?? monthKey(new Date())

  const users = await prisma.user.findMany({
    where: {
      AND: [teamWhere(toOrgPerson(actor)), { isActive: true }, q.departmentId ? { departmentId: q.departmentId } : {}],
    },
    include: { department: true, branch: true },
    orderBy: { name: 'asc' },
  })
  const ids = users.map(u => u.id)

  const [installments, deductions, records, recurringItems, allowanceItems] = await Promise.all([
    prisma.advanceInstallment.groupBy({ by: ['userId'], where: { month, userId: { in: ids } }, _sum: { amount: true } }),
    prisma.deduction.groupBy({ by: ['userId'], where: { month, status: 'APPLIED', userId: { in: ids } }, _sum: { amount: true } }),
    prisma.salaryRecord.findMany({ where: { month, userId: { in: ids } }, include: { payment: true } }),
    recurringFor(ids, month),
    allowancesFor(ids, month),
  ])
  const sumFor = (rows: { userId: number, _sum: { amount: unknown } }[], id: number) =>
    Number(rows.find(r => r.userId === id)?._sum.amount ?? 0)

  const liveSalaries = await Promise.all(users.map(u => getSalary(u, month)))
  const rows = users.map((u, index) => {
    const mine = recurringItems.filter(i => i.userId === u.id)
    const mineAllowances = allowanceItems.filter(i => i.userId === u.id)
    const record = records.find(r => r.userId === u.id)
    const salary = record
      ? {
          baseSalary: Number(record.baseSalary), allowances: Number(record.allowances), grossSalary: Number(record.baseSalary) + Number(record.allowances) + Number(record.overtimeAmount), advances: Number(record.advances),
          deductions: Number(record.deductions), recurring: Number(record.recurring), net: Number(record.net),
          overtimeHours: Number(record.overtimeHours), overtimeAmount: Number(record.overtimeAmount), signedAt: record.signedAt,
        }
      : liveSalaries[index]
    return {
      user: userSummary(u), ...salary, allowanceItems: mineAllowances.map(({ userId: _userId, ...item }) => item), saved: Boolean(record),
      paid: Boolean(record?.payment), paidAt: record?.payment?.paidAt ?? null,
      paymentAmount: record?.payment ? Number(record.payment.amount) : null,
    }
  })

  // Monthly deductions of the month, added up per type
  const byType = new Map<number, { typeId: number, nameAr: string, nameEn: string, total: number }>()
  for (const i of recurringItems) {
    const entry = byType.get(i.typeId) ?? { typeId: i.typeId, nameAr: i.nameAr, nameEn: i.nameEn, total: 0 }
    entry.total = sumMoney([entry.total, i.amount])
    byType.set(i.typeId, entry)
  }

  return {
    month,
    rows,
    totals: (() => {
      const total = computeSalaryWithAllowances(
        rows.reduce((a, r) => a + r.baseSalary, 0),
        rows.map(r => r.allowances),
        rows.map(r => r.advances),
        rows.map(r => r.deductions),
        rows.map(r => r.recurring),
      )
      const overtime = rows.reduce((sum, row) => sum + Number(row.overtimeAmount ?? 0), 0)
      return { ...total, grossSalary: total.grossSalary + overtime, net: total.net + overtime }
    })(),
    recurringByType: [...byType.values()],
  }
})
