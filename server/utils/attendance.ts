import { z } from 'zod'
import type { AttendanceLocation, AttendanceRecord, Branch, Department, User } from '@prisma/client'
import { MAX_RADIUS_METERS, MIN_RADIUS_METERS, sessionMinutes, type WorkArea } from '#shared/business/attendance'
import { userSummary } from './serialize'
import { prisma } from './prisma'

/** Body of POST / PATCH /api/attendance-locations */
export const attendanceLocationSchema = z.object({
  name: z.string().trim().min(1).max(100),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radiusMeters: z.number().int().min(MIN_RADIUS_METERS).max(MAX_RADIUS_METERS),
  isActive: z.boolean().default(true),
  /** The employees who check in / out here (left out = unchanged) */
  userIds: z.array(z.number().int().positive()).max(5000).optional(),
})

/** Prisma `set` for the employees of an area (unknown ids are dropped). */
export async function areaUsersSet(userIds: number[] | undefined) {
  if (userIds === undefined) return undefined
  const found = await prisma.user.findMany({ where: { id: { in: [...new Set(userIds)] } }, select: { id: true } })
  return { set: found }
}

export const serializeAttendanceLocation = (l: AttendanceLocation & { users?: { id: number }[] }) => ({
  id: l.id,
  name: l.name,
  latitude: Number(l.latitude),
  longitude: Number(l.longitude),
  radiusMeters: l.radiusMeters,
  isActive: l.isActive,
  userIds: l.users?.map(u => u.id) ?? [],
})

export const toWorkArea = (l: AttendanceLocation): WorkArea => ({
  id: l.id,
  name: l.name,
  latitude: Number(l.latitude),
  longitude: Number(l.longitude),
  radiusMeters: l.radiusMeters,
})

/** "2026-12-03" → the value stored in a DATE column */
export const dateValue = (day: string) => new Date(`${day}T00:00:00Z`)

export const attendanceInclude = {
  user: { include: { department: true, branch: true } },
  checkInLocation: true,
  checkOutLocation: true,
  breaks: { orderBy: { startedAt: 'asc' as const } },
} as const

type RecordWithPeople = AttendanceRecord & {
  user?: User & { department: Department | null, branch: Branch | null }
  checkInLocation: AttendanceLocation | null
  checkOutLocation: AttendanceLocation | null
}

const point = (lat: unknown, lng: unknown) =>
  lat === null || lng === null ? null : { latitude: Number(lat), longitude: Number(lng) }

export function serializeAttendance(r: RecordWithPeople) {
  return {
    id: r.id,
    date: r.date.toISOString().slice(0, 10),
    user: r.user ? userSummary(r.user) : null,
    checkInAt: r.checkInAt.toISOString(),
    checkInLocation: r.checkInLocation?.name ?? null,
    checkInPoint: point(r.checkInLat, r.checkInLng),
    checkOutAt: r.checkOutAt?.toISOString() ?? null,
    checkOutLocation: r.checkOutLocation?.name ?? null,
    checkOutPoint: point(r.checkOutLat, r.checkOutLng),
    minutes: sessionMinutes(r.checkInAt, r.checkOutAt),
    breaks: ('breaks' in r ? (r as AttendanceRecord & { breaks: { id: number, startedAt: Date, endedAt: Date | null }[] }).breaks : []).map(b => ({ id: b.id, startedAt: b.startedAt.toISOString(), endedAt: b.endedAt?.toISOString() ?? null })),
  }
}
