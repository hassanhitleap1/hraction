// Attendance records. scope=mine (default) → mine; scope=team → my department (director) / everyone (HR, IT, CEO)
import { z } from 'zod'
import type { Prisma } from '@prisma/client'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const schema = z.object({
  scope: z.enum(['mine', 'team']).default('mine'),
  from: day.optional(),
  to: day.optional(),
  userId: z.coerce.number().int().positive().optional(),
})

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const q = parseQuery(event, schema)

  const where: Prisma.AttendanceRecordWhereInput = {}
  if (q.from || q.to) {
    where.date = {
      ...(q.from ? { gte: dateValue(q.from) } : {}),
      ...(q.to ? { lte: dateValue(q.to) } : {}),
    }
  }

  if (q.scope === 'mine') {
    where.userId = actor.id
  }
  else {
    if (actor.role === 'EMPLOYEE') fail(403, 'forbidden')
    where.user = teamWhere(toOrgPerson(actor))
    if (q.userId) where.userId = q.userId
  }

  const rows = await prisma.attendanceRecord.findMany({
    where,
    include: attendanceInclude,
    orderBy: [{ date: 'desc' }, { checkInAt: 'desc' }],
    take: 1000,
  })
  return rows.map(serializeAttendance)
})
