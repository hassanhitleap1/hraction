// HR / IT add an opening balance or an adjustment to an employee's leave ledger.
//  OPENING:    days he had left from before the system, carried into `year` (used first, lost at the end of the year)
//  ADJUSTMENT: days added (+) or removed (−) for `year` (bonus, correction, leave taken before the system…)
import { z } from 'zod'

const schema = z.object({
  leaveType: z.enum(['ANNUAL', 'SICK']),
  kind: z.enum(['OPENING', 'ADJUSTMENT']),
  year: z.number().int(),
  days: z.number().min(-365).max(365).refine(n => n !== 0 && Math.round(n * 100) === n * 100),
  note: z.string().trim().min(2).max(255),
})

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const body = await parseBody(event, schema)
  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) fail(404, 'not_found')
  if (body.kind === 'OPENING' && body.days < 0) fail(400, 'validation_error')
  // Years before his first year in the system are not counted; the future is not known yet
  if (body.year < leaveLedgerFirstYear(user) || body.year > new Date().getUTCFullYear()) fail(400, 'leave_ledger_bad_year')

  const entry = await prisma.leaveLedger.create({
    data: { userId: id, year: body.year, leaveType: body.leaveType, kind: body.kind, days: body.days, note: body.note, createdById: actor.id },
  })
  await reopenLeaveYears(id, body.year)
  await audit(actor.id, 'leave_ledger_added', 'user', id, { entryId: entry.id, ...body })
  return { id: entry.id }
})
