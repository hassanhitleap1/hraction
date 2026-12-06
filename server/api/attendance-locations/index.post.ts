// HR / IT / CEO add a work area (a circle on the map) and choose the employees who check in / out there.
export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const { userIds, ...body } = await parseBody(event, attendanceLocationSchema)
  const users = await areaUsersSet(userIds)
  const row = await prisma.attendanceLocation.create({
    data: { ...body, ...(users ? { users: { connect: users.set } } : {}) },
    include: { users: { select: { id: true } } },
  })
  await audit(actor.id, 'attendance_location_created', 'attendance_location', row.id, { ...body, userIds: row.users.map(u => u.id) })
  return serializeAttendanceLocation(row)
})
