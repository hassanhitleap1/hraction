// HR / IT / CEO choose the attendance areas of one employee (replaces his current list).
import { z } from 'zod'

const schema = z.object({ locationIds: z.array(z.number().int().positive()).max(500) })

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const { locationIds } = await parseBody(event, schema)
  if (!(await prisma.user.findUnique({ where: { id } }))) fail(404, 'not_found')
  const found = await prisma.attendanceLocation.findMany({ where: { id: { in: [...new Set(locationIds)] } }, select: { id: true } })
  const user = await prisma.user.update({
    where: { id },
    data: { attendanceLocations: { set: found } },
    include: { attendanceLocations: { orderBy: { name: 'asc' } } },
  })
  await audit(actor.id, 'employee_attendance_locations_updated', 'user', id, { locationIds: found.map(l => l.id) })
  return user.attendanceLocations.map(serializeAttendanceLocation)
})
