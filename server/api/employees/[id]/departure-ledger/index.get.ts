import { canViewPerson } from '#shared/business/access'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = idParam(event)
  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) fail(404, 'not_found')
  if (!canViewPerson(toOrgPerson(actor), toOrgPerson(user))) fail(403, 'forbidden')
  const entries = await prisma.departureLedger.findMany({
    where: { userId: id }, orderBy: { year: 'desc' },
    include: { createdBy: { select: { name: true } } },
  })
  return entries.map(row => ({ ...row, hours: Number(row.hours), createdBy: row.createdBy?.name ?? null }))
})
