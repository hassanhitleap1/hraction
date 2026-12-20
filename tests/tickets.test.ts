import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ticketNumber } from '../server/utils/tickets.ts'

test('ticket numbers use a stable zero-padded public format', () => {
  assert.equal(ticketNumber(1), 'TKT-000001')
  assert.equal(ticketNumber(123456), 'TKT-123456')
})
