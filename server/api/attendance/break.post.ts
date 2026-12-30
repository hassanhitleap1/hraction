import { z } from 'zod'
import { getHeader } from 'h3'
import { isNativeUserAgent } from '#shared/business/native'

const schema = z.object({ action: z.enum(['start', 'end']) })

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  if (!isNativeUserAgent(getHeader(event, 'user-agent'))) fail(403, 'attendance_app_only')
  const { action } = await parseBody(event, schema)

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`User\` WHERE id = ${actor.id} FOR UPDATE`
    const openRecord = await tx.attendanceRecord.findFirst({ where: { userId: actor.id, checkOutAt: null }, orderBy: { checkInAt: 'desc' } })
    if (!openRecord) return { error: 'no_open_attendance' as const }
    const openBreak = await tx.attendanceBreak.findFirst({ where: { attendanceRecordId: openRecord.id, endedAt: null }, orderBy: { startedAt: 'desc' } })
    if (action === 'start') {
      if (openBreak) return { error: 'break_already_started' as const }
      const record = await tx.attendanceBreak.create({ data: { attendanceRecordId: openRecord.id, startedAt: new Date() } })
      return { error: null, record }
    }
    if (!openBreak) return { error: 'no_open_break' as const }
    const record = await tx.attendanceBreak.update({ where: { id: openBreak.id }, data: { endedAt: new Date() } })
    return { error: null, record }
  })
  if (result.error) fail(409, result.error)
  await audit(actor.id, action === 'start' ? 'attendance_break_started' : 'attendance_break_ended', 'attendance', result.record!.attendanceRecordId, { breakId: result.record!.id })
  return { id: result.record!.id, startedAt: result.record!.startedAt.toISOString(), endedAt: result.record!.endedAt?.toISOString() ?? null }
})
