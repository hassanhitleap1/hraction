// The monthly deductions an employee has in a month (default: this month). Who can see his salary can see them.
import { z } from 'zod'
import { canViewPerson } from '#shared/business/access'
import { isValidMonth, monthKey } from '#shared/business/calc'

const query = z.object({ month: z.string().refine(isValidMonth).optional() })

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = idParam(event)
  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) fail(404, 'not_found')
  if (!canViewPerson(toOrgPerson(actor), toOrgPerson(user))) fail(403, 'forbidden')

  const month = parseQuery(event, query).month ?? monthKey(new Date())
  const items = await recurringFor([id], month)
  return { month, items: items.map(({ userId: _userId, ...item }) => item) }
})
