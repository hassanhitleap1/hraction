// My attendance today: am I checked in, today's sessions, and the areas I may check in from.
import { companyDate } from '#shared/business/attendance'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const day = companyDate(new Date())

  const [records, areas] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { userId: actor.id, date: dateValue(day) },
      include: { checkInLocation: true, checkOutLocation: true },
      orderBy: { checkInAt: 'asc' },
    }),
    prisma.attendanceLocation.findMany({
      where: { isActive: true, users: { some: { id: actor.id } } },
      select: { name: true, latitude: true, longitude: true, radiusMeters: true },
      orderBy: { name: 'asc' },
    }),
  ])

  return {
    date: day,
    checkedIn: records.some(r => !r.checkOutAt),
    areas: areas.map(a => ({ name: a.name, latitude: Number(a.latitude), longitude: Number(a.longitude), radiusMeters: a.radiusMeters })),
    records: records.map(serializeAttendance),
  }
})
