import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  checkPunch,
  companyDate,
  distanceMeters,
  distanceToNearestArea,
  findWorkArea,
  MIN_RADIUS_METERS,
  sessionMinutes,
  type PunchInput,
  type WorkArea,
} from '../shared/business/attendance.ts'

// Two offices in Amman, about 2.3 km apart
const office: WorkArea = { id: 1, name: 'Office', latitude: 31.9539, longitude: 35.9106, radiusMeters: 100 }
const branch: WorkArea = { id: 2, name: 'Branch', latitude: 31.9700, longitude: 35.8950, radiusMeters: 50 }

test('distanceMeters: zero for the same point, ~111 m per 0.001° of latitude', () => {
  assert.equal(distanceMeters(office, office), 0)
  const d = distanceMeters(office, { latitude: office.latitude + 0.001, longitude: office.longitude })
  assert.ok(Math.abs(d - 111.2) < 1, `got ${d}`)
})

test('findWorkArea: inside, on the edge, and outside', () => {
  assert.equal(findWorkArea(office, [office, branch])?.area.id, 1)
  // ~89 m north of the office: inside its 100 m radius
  assert.equal(findWorkArea({ latitude: 31.9547, longitude: 35.9106 }, [office, branch])?.area.id, 1)
  // ~145 m north: outside
  assert.equal(findWorkArea({ latitude: 31.9552, longitude: 35.9106 }, [office, branch]), null)
  assert.equal(findWorkArea(office, []), null)
})

test('distanceToNearestArea: metres to the edge of the closest area', () => {
  const p = { latitude: 31.9552, longitude: 35.9106 } // ~145 m from the office centre
  const d = distanceToNearestArea(p, [office, branch])!
  assert.ok(d > 40 && d < 50, `got ${d}`)
  assert.equal(distanceToNearestArea(office, [office]), 0)
  assert.equal(distanceToNearestArea(office, []), null)
})

test('companyDate: the day in Amman, not in UTC', () => {
  // 22:30 UTC on 1 Dec is 01:30 on 2 Dec in Amman (UTC+3)
  assert.equal(companyDate(new Date('2026-12-01T22:30:00Z')), '2026-12-02')
  assert.equal(companyDate(new Date('2026-12-01T10:00:00Z')), '2026-12-01')
})

const ok: PunchInput = { action: 'in', hasOpenSessionToday: false, isMock: false, accuracy: 15, insideArea: true, hasAreas: true }

test('checkPunch: a normal check-in and check-out are accepted', () => {
  assert.equal(checkPunch(ok), null)
  assert.equal(checkPunch({ ...ok, action: 'out', hasOpenSessionToday: true }), null)
  assert.equal(checkPunch({ ...ok, accuracy: null }), null)
})

test('checkPunch: a faked location is always reported first', () => {
  assert.equal(checkPunch({ ...ok, isMock: true }), 'fake_location')
  assert.equal(checkPunch({ ...ok, isMock: true, insideArea: false, accuracy: 900 }), 'fake_location')
  assert.equal(checkPunch({ ...ok, isMock: true, hasOpenSessionToday: true }), 'fake_location')
})

test('checkPunch: in twice / out without in', () => {
  assert.equal(checkPunch({ ...ok, hasOpenSessionToday: true }), 'already_checked_in')
  assert.equal(checkPunch({ ...ok, action: 'out' }), 'not_checked_in')
})

test('checkPunch: area and accuracy rules', () => {
  assert.equal(checkPunch({ ...ok, hasAreas: false, insideArea: false }), 'no_attendance_area_assigned')
  assert.equal(checkPunch({ ...ok, accuracy: 250 }), 'location_inaccurate')
  assert.equal(checkPunch({ ...ok, insideArea: false }), 'outside_attendance_area')
})

test('sessionMinutes', () => {
  assert.equal(sessionMinutes('2026-12-01T06:00:00Z', '2026-12-01T14:30:00Z'), 510)
  assert.equal(sessionMinutes('2026-12-01T06:00:00Z', null), null)
})

test('a work area can be as small as 5 m', () => {
  assert.equal(MIN_RADIUS_METERS, 5)
  // ~4 m from the centre of a 5 m area: inside; ~9 m: outside
  const tiny: WorkArea = { id: 3, name: 'Desk', latitude: 31.9539, longitude: 35.9106, radiusMeters: 5 }
  assert.ok(findWorkArea({ latitude: 31.953936, longitude: 35.9106 }, [tiny]))
  assert.equal(findWorkArea({ latitude: 31.953981, longitude: 35.9106 }, [tiny]), null)
})
