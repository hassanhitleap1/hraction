// The leave ledger of an employee: HR's opening balances / adjustments and the frozen year-end results
// (carried over / lost), newest year first. Who can see his balance can see it.
import { canViewPerson } from '#shared/business/access'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = idParam(event)
  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) fail(404, 'not_found')
  if (!canViewPerson(toOrgPerson(actor), toOrgPerson(user))) fail(403, 'forbidden')

  // Closes the years that are over (writes their CARRY_IN / EXPIRED rows) so the list is complete
  await getBalances(user, await getSettings())

  const rows = await prisma.leaveLedger.findMany({
    where: { userId: id },
    orderBy: [{ year: 'desc' }, { leaveType: 'asc' }, { id: 'asc' }],
    select: {
      id: true, year: true, leaveType: true, kind: true, days: true, note: true, createdAt: true,
      createdBy: { select: { name: true } },
    },
  })
  return {
    firstYear: leaveLedgerFirstYear(user),
    entries: rows.map(r => ({ ...r, days: Number(r.days), createdBy: r.createdBy?.name ?? null })),
  }
})
