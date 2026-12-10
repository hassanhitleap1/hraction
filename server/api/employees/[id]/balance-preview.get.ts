// Annual / sick balance of an employee as it would be with another hire date (the edit form's preview).
// ?hireDate=YYYY-MM-DD — nothing is saved; the leave taken is read from his requests.
import { canViewPerson } from '#shared/business/access'
import { parseDateOnly } from '#shared/business/calc'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = idParam(event)
  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) fail(404, 'not_found')
  if (!canViewPerson(toOrgPerson(actor), toOrgPerson(user))) fail(403, 'forbidden')

  const raw = getQuery(event).hireDate
  const hireDate = typeof raw === 'string' && raw ? parseDateOnly(raw) : user.hireDate
  if (hireDate === null && typeof raw === 'string' && raw) fail(400, 'invalid_date')

  // A hypothetical hire date: never freeze anything in the leave ledger
  const balances = await getBalances({ ...user, hireDate }, await getSettings(), new Date(), { persist: false })
  return { annual: balances.annual, sick: balances.sick }
})
