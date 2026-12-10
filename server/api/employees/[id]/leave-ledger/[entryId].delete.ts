// HR / IT delete an opening balance or an adjustment (the system's year-end rows can't be deleted, only recalculated).
export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const entryId = idParam(event, 'entryId')
  const entry = await prisma.leaveLedger.findFirst({ where: { id: entryId, userId: id } })
  if (!entry) fail(404, 'not_found')
  if (entry.kind !== 'OPENING' && entry.kind !== 'ADJUSTMENT') fail(400, 'leave_ledger_system_entry')

  await prisma.leaveLedger.delete({ where: { id: entryId } })
  await reopenLeaveYears(id, entry.year)
  await audit(actor.id, 'leave_ledger_deleted', 'user', id, {
    entryId, year: entry.year, leaveType: entry.leaveType, kind: entry.kind, days: Number(entry.days), note: entry.note,
  })
  return { ok: true }
})
