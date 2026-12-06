// HR / IT / CEO move, resize, rename or switch off a work area. Past records keep their link to it.
export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const { userIds, ...body } = await parseBody(event, attendanceLocationSchema)
  if (!(await prisma.attendanceLocation.findUnique({ where: { id } }))) fail(404, 'not_found')
  const row = await prisma.attendanceLocation.update({
    where: { id },
    data: { ...body, users: await areaUsersSet(userIds) },
    include: { users: { select: { id: true } } },
  })
  await audit(actor.id, 'attendance_location_updated', 'attendance_location', id, { ...body, userIds: row.users.map(u => u.id) })
  return serializeAttendanceLocation(row)
})
