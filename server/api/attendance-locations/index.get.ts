// Work areas for check in / out. HR / IT / CEO only.
export default defineEventHandler(async (event) => {
  await requireManager(event)
  const rows = await prisma.attendanceLocation.findMany({
    orderBy: { name: 'asc' },
    include: { users: { select: { id: true } } },
  })
  return rows.map(serializeAttendanceLocation)
})
