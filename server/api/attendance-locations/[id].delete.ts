// HR / IT / CEO delete a work area. Past records stay (they just lose the area's name).
export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  if (!(await prisma.attendanceLocation.findUnique({ where: { id } }))) fail(404, 'not_found')
  await prisma.attendanceLocation.delete({ where: { id } })
  await audit(actor.id, 'attendance_location_deleted', 'attendance_location', id)
  return { ok: true }
})
