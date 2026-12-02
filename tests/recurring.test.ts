import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeSalary } from '../shared/business/calc.ts'
import { isActiveIn, planRecurringChange, type RecurringRow } from '../shared/business/recurring.ts'

const row = (id: number, typeId: number, amount: number, startMonth: string, endMonth: string | null = null): RecurringRow =>
  ({ id, typeId, amount, startMonth, endMonth })

test('a monthly deduction applies from its start month until its end month (both included)', () => {
  const r = row(1, 1, 50, '2026-03', '2026-08')
  assert.equal(isActiveIn(r, '2026-02'), false)
  assert.equal(isActiveIn(r, '2026-03'), true)
  assert.equal(isActiveIn(r, '2026-08'), true)
  assert.equal(isActiveIn(r, '2026-09'), false)
  assert.equal(isActiveIn(row(2, 1, 50, '2026-03'), '2030-01'), true, 'no end month = every month')
})

test('net salary takes the monthly deductions off too', () => {
  const s = computeSalary(800, [], [], [200, 30, 50])
  assert.equal(s.recurring, 280)
  assert.equal(s.net, 520)
  assert.deepEqual(computeSalary(500, [100], [10]), { baseSalary: 500, advances: 100, deductions: 10, recurring: 0, net: 390 })
  assert.equal(computeSalary(0.3, [], [], [0.1, 0.2]).net, 0, 'no floating point drift')
})

test('saving the same list again changes nothing', () => {
  const plan = planRecurringChange([row(1, 1, 200, '2026-01')], [{ typeId: 1, amount: 200 }], '2026-12')
  assert.deepEqual(plan, { create: [], end: [], remove: [] })
})

test('a new type starts from the chosen month', () => {
  const plan = planRecurringChange([], [{ typeId: 3, amount: 50 }], '2026-12')
  assert.deepEqual(plan, { create: [{ typeId: 3, amount: 50, startMonth: '2026-12' }], end: [], remove: [] })
})

test('a new amount ends the old one the month before, so past months keep their amount', () => {
  const plan = planRecurringChange([row(1, 1, 200, '2026-01')], [{ typeId: 1, amount: 220 }], '2027-01')
  assert.deepEqual(plan, {
    create: [{ typeId: 1, amount: 220, startMonth: '2027-01' }],
    end: [{ id: 1, endMonth: '2026-12' }],
    remove: [],
  })
})

test('changing the amount in the month it started just replaces it', () => {
  const plan = planRecurringChange([row(1, 1, 200, '2026-12')], [{ typeId: 1, amount: 210 }], '2026-12')
  assert.deepEqual(plan, { create: [{ typeId: 1, amount: 210, startMonth: '2026-12' }], end: [], remove: [1] })
})

test('removing a type ends it (or deletes it if it never applied yet)', () => {
  const rows = [row(1, 1, 200, '2026-01'), row(2, 2, 30, '2026-12'), row(3, 3, 50, '2026-01', '2026-06')]
  const plan = planRecurringChange(rows, [], '2026-12')
  assert.deepEqual(plan, { create: [], end: [{ id: 1, endMonth: '2026-11' }], remove: [2] })
})

test('amounts compare exactly (fils), not as floating point', () => {
  const plan = planRecurringChange([row(1, 1, 0.3, '2026-01')], [{ typeId: 1, amount: 0.1 + 0.2 }], '2026-12')
  assert.deepEqual(plan, { create: [], end: [], remove: [] })
})
