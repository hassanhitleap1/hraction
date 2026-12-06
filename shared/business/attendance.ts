// Attendance (الحضور والانصراف): check in / check out from inside a work area set by HR / IT.
//
//  - A work area is a circle: a centre point and a radius in metres.
//  - HR / IT / CEO assign each employee his own area(s); he can check in / out only inside those.
//  - Check in / out only works from the mobile app, which reports whether the phone's
//    location is faked (mock location apps). Faked locations are refused.
//  - Each check-in starts a session; check-out closes today's open session.
//    A session left open on an earlier day is not closed by today's check-out.

/** The company's time zone: decides which day a check-in belongs to. */
export const COMPANY_TIME_ZONE = 'Asia/Amman'

/** Readings less precise than this (in metres) are refused: the phone should try again outdoors / with GPS on. */
export const MAX_ACCURACY_METERS = 100

export const MIN_RADIUS_METERS = 20
export const MAX_RADIUS_METERS = 5000

export interface GeoPoint {
  latitude: number
  longitude: number
}

export interface WorkArea extends GeoPoint {
  id: number
  name: string
  radiusMeters: number
}

/** Distance in metres between two points (haversine). */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6_371_000
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLng = rad(b.longitude - a.longitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** The nearest work area that contains `point`, or null when it is outside all of them. */
export function findWorkArea<T extends WorkArea>(point: GeoPoint, areas: T[]): { area: T, distance: number } | null {
  let best: { area: T, distance: number } | null = null
  for (const area of areas) {
    const distance = distanceMeters(point, area)
    if (distance <= area.radiusMeters && (!best || distance < best.distance)) best = { area, distance }
  }
  return best
}

/** How far `point` is from the edge of the closest work area (for the "you are X m away" message). */
export function distanceToNearestArea(point: GeoPoint, areas: WorkArea[]): number | null {
  if (!areas.length) return null
  return Math.min(...areas.map(a => Math.max(0, distanceMeters(point, a) - a.radiusMeters)))
}

/** "YYYY-MM-DD" of `date` in the company's time zone. */
export function companyDate(date: Date, timeZone = COMPANY_TIME_ZONE): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

export type AttendanceAction = 'in' | 'out'

export interface PunchInput {
  action: AttendanceAction
  /** Is there a check-in today that has not been checked out yet? */
  hasOpenSessionToday: boolean
  isMock: boolean
  accuracy: number | null
  /** Inside one of HIS active areas */
  insideArea: boolean
  /** Has at least one active area assigned to him */
  hasAreas: boolean
}

export type PunchError =
  | 'fake_location'
  | 'no_attendance_area_assigned'
  | 'location_inaccurate'
  | 'outside_attendance_area'
  | 'already_checked_in'
  | 'not_checked_in'

/** Can this check-in / check-out be recorded? Faked locations are checked first, so they are always reported. */
export function checkPunch(input: PunchInput): PunchError | null {
  if (input.isMock) return 'fake_location'
  if (input.action === 'in' && input.hasOpenSessionToday) return 'already_checked_in'
  if (input.action === 'out' && !input.hasOpenSessionToday) return 'not_checked_in'
  if (!input.hasAreas) return 'no_attendance_area_assigned'
  if (input.accuracy !== null && input.accuracy > MAX_ACCURACY_METERS) return 'location_inaccurate'
  if (!input.insideArea) return 'outside_attendance_area'
  return null
}

/** Whole minutes between check-in and check-out (null while still open). */
export function sessionMinutes(checkInAt: Date | string, checkOutAt: Date | string | null): number | null {
  if (!checkOutAt) return null
  return Math.max(0, Math.round((new Date(checkOutAt).getTime() - new Date(checkInAt).getTime()) / 60_000))
}
