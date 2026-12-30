import { canViewAll } from '#shared/business/access'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const rows = await prisma.custodyItem.findMany({
    where: canViewAll(actor.role) ? {} : actor.role === 'DIRECTOR'
      ? { OR: [{ userId: actor.id }, { user: teamWhere(toOrgPerson(actor)) }] }
      : { userId: actor.id },
    include: { user: { select: { id: true, name: true, position: true } }, assignedBy: { select: { id: true, name: true } } },
    orderBy: [{ returnedAt: 'asc' }, { assignedAt: 'desc' }],
  })
  return rows.map(row => ({ ...row, value: row.value === null ? null : Number(row.value) }))
})
