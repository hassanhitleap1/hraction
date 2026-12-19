import { z } from 'zod'
import { canViewPerson } from '#shared/business/access'
import { isValidMonth, monthKey } from '#shared/business/calc'

const querySchema = z.object({ month: z.string().refine(isValidMonth).optional() })

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = idParam(event)
  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) fail(404, 'not_found')
  if (!canViewPerson(toOrgPerson(actor), toOrgPerson(user))) fail(403, 'forbidden')
  const month = parseQuery(event, querySchema).month ?? monthKey(new Date())
  const [rows, types] = await Promise.all([
    allowancesFor([id], month),
    prisma.allowanceType.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
  ])
  return {
    month,
    items: rows.map(({ userId: _userId, ...row }) => row),
    types: types.map(type => ({ id: type.id, nameAr: type.nameAr, nameEn: type.nameEn, defaultAmount: Number(type.defaultAmount) })),
  }
})
