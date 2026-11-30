import { test } from 'node:test'
import assert from 'node:assert/strict'
import { POLL_SECONDS, pickNewNotifications } from '../shared/business/liveNotifications.ts'

const n = (...ids: number[]) => ids.map(id => ({ id }))

test('checks every 15 seconds', () => {
  assert.equal(POLL_SECONDS, 15)
})

test('the first check after login shows nothing (old unread are not new)', () => {
  const r = pickNewNotifications(null, 7, n(12, 11))
  assert.deepEqual(r.fresh, [])
  assert.deepEqual(r.seen, { userId: 7, lastId: 12 })
})

test('only notifications that arrived since the last check, oldest first', () => {
  const r = pickNewNotifications({ userId: 7, lastId: 12 }, 7, n(14, 13, 12))
  assert.deepEqual(r.fresh, n(13, 14))
  assert.deepEqual(r.seen, { userId: 7, lastId: 14 })
})

test('reading notifications does not bring old ones back', () => {
  const read = pickNewNotifications({ userId: 7, lastId: 14 }, 7, n())
  assert.deepEqual(read.seen, { userId: 7, lastId: 14 })
  assert.deepEqual(pickNewNotifications(read.seen, 7, n(11)).fresh, [])
})

test('the first notification of someone who had none is shown', () => {
  const first = pickNewNotifications(null, 7, n())
  assert.deepEqual(pickNewNotifications(first.seen, 7, n(1)).fresh, n(1))
})

test('another user on the same screen starts over', () => {
  const r = pickNewNotifications({ userId: 7, lastId: 3 }, 8, n(20))
  assert.deepEqual(r.fresh, [])
  assert.deepEqual(r.seen, { userId: 8, lastId: 20 })
})
