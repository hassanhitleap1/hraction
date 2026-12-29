import { z } from 'zod'

const schema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) })

export default defineEventHandler(async (event) => {
  await requireManager(event)
  const { month } = parseQuery(event, schema)
  const start = dateValue(month + '-01')
  const [year, monthNumber] = month.split('-').map(Number)
  const end = new Date(Date.UTC(year!, monthNumber!, 1))

  const users = await prisma.user.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      photoUrl: true,
      requests: {
        where: { kind: 'ADVANCE', createdAt: { gte: start, lt: end } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, amount: true, installments: true, status: true, createdAt: true },
      },
      advanceInstallments: {
        where: { month },
        select: { id: true, requestId: true, amount: true },
      },
    },
    orderBy: { name: 'asc' },
  })

  const employees = users.map((user) => {
    const requests = user.requests.map(request => ({
      id: request.id,
      amount: Number(request.amount ?? 0),
      installments: request.installments ?? 1,
      status: request.status,
      createdAt: request.createdAt.toISOString(),
    }))
    const requestedAmount = requests.reduce((total, request) => total + request.amount, 0)
    const approvedAmount = requests.filter(request => request.status === 'APPROVED').reduce((total, request) => total + request.amount, 0)
    const installmentAmount = user.advanceInstallments.reduce((total, installment) => total + Number(installment.amount), 0)
    return {
      user: { id: user.id, name: user.name, photoUrl: user.photoUrl },
      requests,
      requestedAmount,
      approvedAmount,
      installmentAmount,
      installmentCount: user.advanceInstallments.length,
    }
  })

  return {
    month,
    employees,
    totals: {
      requestCount: employees.reduce((total, employee) => total + employee.requests.length, 0),
      requestedAmount: employees.reduce((total, employee) => total + employee.requestedAmount, 0),
      approvedAmount: employees.reduce((total, employee) => total + employee.approvedAmount, 0),
      installmentAmount: employees.reduce((total, employee) => total + employee.installmentAmount, 0),
    },
  }
})
