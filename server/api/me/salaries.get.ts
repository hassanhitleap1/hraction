// Salary history of the logged-in user (generated monthly by HR).
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const records = await prisma.salaryRecord.findMany({
    where: { userId: user.id },
    include: { payment: true },
    orderBy: { month: 'desc' },
    take: 24,
  })
  return records.map(r => ({
    month: r.month,
    baseSalary: Number(r.baseSalary),
    allowances: Number(r.allowances),
    grossSalary: Number(r.baseSalary) + Number(r.allowances) + Number(r.overtimeAmount),
    advances: Number(r.advances),
    deductions: Number(r.deductions),
    recurring: Number(r.recurring),
    net: Number(r.net),
    overtimeHours: Number(r.overtimeHours),
    overtimeAmount: Number(r.overtimeAmount),
    signedAt: r.signedAt?.toISOString() ?? null,
    paid: Boolean(r.payment),
    paidAt: r.payment?.paidAt ?? null,
    paymentAmount: r.payment ? Number(r.payment.amount) : null,
  }))
})
