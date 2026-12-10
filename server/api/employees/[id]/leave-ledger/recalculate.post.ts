// HR / IT: calculate all the closed years of an employee again with the current rules and requests
// (the frozen carried-over / lost days are deleted and written again on the next read).
export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) fail(404, 'not_found')

  await reopenLeaveYears(id)
  const balances = await getBalances(user, await getSettings())
  await audit(actor.id, 'leave_ledger_recalculated', 'user', id, { annualCarry: balances.annual.carryOver, sickCarry: balances.sick.carryOver })
  return { ok: true }
})
