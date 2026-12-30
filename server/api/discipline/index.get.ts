import { canViewAll } from '#shared/business/access'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const rows = await prisma.disciplineRecord.findMany({
    where: canViewAll(actor.role) ? {} : actor.role === 'DIRECTOR'
      ? { OR: [{ userId: actor.id }, { user: teamWhere(toOrgPerson(actor)) }] }
      : { userId: actor.id },
    include: { user: { select: { id: true, name: true, position: true } }, createdBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 500,
  })
  return rows.map(row => ({ ...row, amount: row.amount === null ? null : Number(row.amount) }))
})
