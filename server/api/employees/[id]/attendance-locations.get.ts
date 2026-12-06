// The attendance areas an employee may check in / out from. Whoever can see the employee can see them.
import { canViewPerson } from '#shared/business/access'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = idParam(event)
  const user = await prisma.user.findUnique({ where: { id }, include: { attendanceLocations: { orderBy: { name: 'asc' } } } })
  if (!user) fail(404, 'not_found')
  if (!canViewPerson(toOrgPerson(actor), toOrgPerson(user))) fail(403, 'forbidden')
  return user.attendanceLocations.map(serializeAttendanceLocation)
})
