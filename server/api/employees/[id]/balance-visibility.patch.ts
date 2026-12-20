import { z } from 'zod'

const schema = z.object({
  showAnnualBalance: z.boolean(),
  showDepartureBalance: z.boolean(),
})

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const input = await parseBody(event, schema)
  const employee = await prisma.user.findUnique({ where: { id }, select: { id: true } })
  if (!employee) fail(404, 'not_found')

  const updated = await prisma.user.update({
    where: { id },
    data: input,
    include: { department: true, branch: true },
  })
  await audit(actor.id, 'employee_balance_visibility_updated', 'user', id, input)
  return serializeUser(updated)
})
