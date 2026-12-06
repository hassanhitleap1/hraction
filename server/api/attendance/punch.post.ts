// Check in / check out (الحضور والانصراف), only inside the employee's own areas.
// Mobile app only: the app reports whether the location is faked.
import { z } from 'zod'
import { getHeader } from 'h3'
import { checkPunch, companyDate, distanceToNearestArea, findWorkArea } from '#shared/business/attendance'
import { isNativeUserAgent } from '#shared/business/native'

const schema = z.object({
  action: z.enum(['in', 'out']),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100_000).nullable(),
  isMock: z.boolean(),
})

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  if (!isNativeUserAgent(getHeader(event, 'user-agent'))) fail(403, 'attendance_app_only')
  const body = await parseBody(event, schema)
  const point = { latitude: body.latitude, longitude: body.longitude }
  const accuracy = body.accuracy === null ? null : Math.round(body.accuracy)

  // Only the areas assigned to him count
  const areas = (await prisma.attendanceLocation.findMany({
    where: { isActive: true, users: { some: { id: actor.id } } },
  })).map(toWorkArea)
  const match = findWorkArea(point, areas)

  const now = new Date()
  const today = dateValue(companyDate(now))

  // One punch at a time per employee (a double tap must not create two check-ins)
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`User\` WHERE id = ${actor.id} FOR UPDATE`
    const open = await tx.attendanceRecord.findFirst({
      where: { userId: actor.id, date: today, checkOutAt: null },
      orderBy: { checkInAt: 'desc' },
    })

    const error = checkPunch({
      action: body.action,
      hasOpenSessionToday: !!open,
      isMock: body.isMock,
      accuracy,
      insideArea: !!match,
      hasAreas: areas.length > 0,
    })
    if (error) return { error, record: null }

    const record = body.action === 'in'
      ? await tx.attendanceRecord.create({
          data: {
            userId: actor.id,
            date: today,
            checkInAt: now,
            checkInLat: body.latitude,
            checkInLng: body.longitude,
            checkInAccuracy: accuracy,
            checkInLocationId: match!.area.id,
          },
          include: attendanceInclude,
        })
      : await tx.attendanceRecord.update({
          where: { id: open!.id },
          data: {
            checkOutAt: now,
            checkOutLat: body.latitude,
            checkOutLng: body.longitude,
            checkOutAccuracy: accuracy,
            checkOutLocationId: match!.area.id,
          },
          include: attendanceInclude,
        })
    return { error: null, record }
  })

  if (result.error !== null) {
    // Keep a trace of faked locations for HR / IT
    if (result.error === 'fake_location') {
      await audit(actor.id, 'attendance_fake_location', 'attendance', null, { action: body.action, ...point, accuracy })
    }
    const distance = result.error === 'outside_attendance_area' ? distanceToNearestArea(point, areas) : null
    fail(422, result.error, distance !== null ? { distance: Math.round(distance) } : undefined)
  }

  return { action: body.action, record: serializeAttendance(result.record!) }
})
