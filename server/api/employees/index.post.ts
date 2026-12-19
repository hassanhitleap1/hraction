// HR / IT add an employee.
// Password: the one typed by HR / IT (with an optional "must change at first login"),
// or, when left empty, the phone number (must be changed at first login).
import { passwordData } from '~~/server/utils/employeeInput'
import { hashPassword } from '#shared/business/password'
import { monthKey } from '#shared/business/calc'

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const input = await parseBody(event, employeeSchema)
  const allowances = input.allowances ?? []
  const keys = allowances.map(item => item.typeId)
  if (new Set(keys).size !== keys.length) fail(400, 'validation_error')
  if (keys.length && (await prisma.allowanceType.count({ where: { id: { in: keys } } })) !== keys.length) fail(400, 'unknown_allowance_type')
  const data = await toEmployeeData(input)

  const user = await prisma.user.create({
    data: {
      ...data,
      passwordHash: await hashPassword(data.phone),
      mustChangePassword: true,
      ...(await passwordData(input, data.phone)),
    },
    include: { department: true, branch: true },
  })
  if (allowances.length) {
    await prisma.employeeAllowance.createMany({ data: allowances.map(item => ({ ...item, userId: user.id, startMonth: monthKey(new Date()) })) })
  }
  await audit(actor.id, 'employee_created', 'user', user.id, { phone: user.phone, role: user.role, allowanceCount: allowances.length })
  return serializeUser(user)
})
