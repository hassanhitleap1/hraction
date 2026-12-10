import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addMonths,
  checkBalance,
  computeSalary,
  countVacationDays,
  hoursBetween,
  installmentPlan,
  isValidMonth,
  isValidTime,
  monthRange,
  parseDateOnly,
  sumMoney,
} from '../shared/business/calc.ts'

test('parseDateOnly validates real calendar dates', () => {
  assert.equal(parseDateOnly('2026-11-16')?.toISOString(), '2026-11-16T00:00:00.000Z')
  assert.equal(parseDateOnly('2026-02-30'), null)
  assert.equal(parseDateOnly('16/11/2026'), null)
})

test('vacation days skip Fridays', () => {
  // 2026-11-16 is a Monday → Mon..Sun = 7 days, minus Friday = 6
  const start = parseDateOnly('2026-11-16')!
  const end = parseDateOnly('2026-11-22')!
  assert.equal(countVacationDays(start, end, [5]), 6)
  assert.equal(countVacationDays(start, end, [5, 6]), 5)
  assert.equal(countVacationDays(start, start, [5]), 1)
  assert.equal(countVacationDays(end, start, [5]), 0, 'end before start')
})

test('hourly leave duration', () => {
  assert.equal(hoursBetween('09:00', '11:30'), 2.5)
  assert.equal(hoursBetween('13:15', '14:00'), 0.75)
  assert.equal(hoursBetween('14:00', '13:00'), 0)
  assert.equal(isValidTime('24:00'), false)
  assert.equal(isValidTime('08:05'), true)
})

test('months', () => {
  assert.equal(addMonths('2026-11', 1), '2026-12')
  assert.equal(addMonths('2026-12', 1), '2027-01')
  assert.equal(addMonths('2026-01', -1), '2025-12')
  assert.equal(addMonths('2026-03', 14), '2027-05')
  assert.equal(monthRange('2026-02').end.toISOString().slice(0, 10), '2026-02-28')
  assert.equal(isValidMonth('2026-13'), false)
})

test('balance check', () => {
  assert.deepEqual(checkBalance(14, 5, 9), { ok: true, remaining: 9 })
  assert.deepEqual(checkBalance(14, 5, 10), { ok: false, remaining: 9 })
  assert.deepEqual(checkBalance(14, 20, 1), { ok: false, remaining: 0 })
  assert.deepEqual(checkBalance(8, 2.5, 0), { ok: false, remaining: 5.5 })
})

test('installment plan sums exactly', () => {
  const plan = installmentPlan(100, 3, '2026-12')
  assert.deepEqual(plan.map(p => p.month), ['2026-12', '2027-01', '2027-02'])
  assert.deepEqual(plan.map(p => p.amount), [33.333, 33.333, 33.334])
  assert.equal(sumMoney(plan.map(p => p.amount)), 100)
  assert.deepEqual(installmentPlan(250, 1, '2026-12'), [{ month: '2026-12', amount: 250 }])
})

test('net salary', () => {
  assert.deepEqual(computeSalary('500.000', [100, '50.5'], ['10.25']), {
    baseSalary: 500,
    advances: 150.5,
    deductions: 10.25,
    recurring: 0,
    net: 339.25,
  })
  assert.equal(computeSalary(0.3, [0.1], [0.2]).net, 0, 'no floating point drift')
})

test('accruedLeaveDays earns 14/12/30 per day from Jan 1 or the hire date', async () => {
  const { accruedLeaveDays } = await import('../shared/business/calc.ts')
  const d = (s: string) => new Date(`${s}T00:00:00.000Z`)
  // Hired 2 years ago: Jan 1 → Nov 21 = 10×30 + 21 = 321 days → 321 × 14/360
  assert.equal(accruedLeaveDays(d('2024-05-10'), d('2026-11-21')), 12.48)
  assert.equal(accruedLeaveDays(null, d('2026-11-21')), 12.48)
  // Full year
  assert.equal(accruedLeaveDays(null, d('2026-12-31')), 14)
  // Hired this year on Mar 15: Mar 15 → Nov 21 = 8×30 + 6 + 1 = 247 days
  assert.equal(accruedLeaveDays(d('2026-03-15'), d('2026-11-21')), Math.round(247 * 14 / 360 * 100) / 100)
  // Hired 2026-11-21, worked 5 days → 5 × 14/360 ≈ 0.19
  assert.equal(accruedLeaveDays(d('2026-11-21'), d('2026-11-25')), 0.19)
  // Not hired yet
  assert.equal(accruedLeaveDays(d('2026-12-01'), d('2026-11-21')), 0)
  // First day of work earns one day's share
  assert.equal(accruedLeaveDays(null, d('2026-01-01')), 0.04)
})

test('more than 5 years of service = 21 days a year, up to 5 years = 14', async () => {
  const { accruedLeaveDays, annualLeaveEntitlement } = await import('../shared/business/calc.ts')
  const d = (s: string) => new Date(`${s}T00:00:00.000Z`)
  assert.equal(annualLeaveEntitlement(null, d('2026-11-29')), 14)
  assert.equal(annualLeaveEntitlement(d('2021-11-29'), d('2026-11-29')), 14, 'exactly 5 years')
  assert.equal(annualLeaveEntitlement(d('2021-11-29'), d('2026-11-30')), 21, 'more than 5 years')
  // Passed 5 years long ago: whole year at 21
  assert.equal(accruedLeaveDays(d('2015-03-01'), d('2026-12-31')), 21)
  // Hired 2021-07-01 → 21 from 2026-07-02: Jan 1 → Jul 1 = 181 days at 14, Jul 2 → Dec 31 = 179 days at 21
  assert.equal(accruedLeaveDays(d('2021-07-01'), d('2026-12-31')), Math.round((181 * 14 + 179 * 21) / 360 * 100) / 100)
})

test('per-employee weekend days override the company setting', async () => {
  const { parseWeekendDays, formatWeekendDays, effectiveWeekendDays } = await import('../shared/business/calc.ts')
  assert.equal(parseWeekendDays(null), null)
  assert.deepEqual(parseWeekendDays('6,5,5,9,x'), [5, 6])
  assert.deepEqual(parseWeekendDays(''), []) // works every day
  assert.equal(formatWeekendDays([6, 5, 5]), '5,6')
  assert.equal(formatWeekendDays(null), null)
  assert.deepEqual(effectiveWeekendDays(null, [5]), [5]) // company default
  assert.deepEqual(effectiveWeekendDays('5,6', [5]), [5, 6]) // his own
  assert.deepEqual(effectiveWeekendDays('', [5]), []) // no days off
  // A Fri+Sat employee: Thu 2026-11-19 → Sun 2026-11-22 = Thu + Sun = 2 days
  const d = (s: string) => new Date(`${s}T00:00:00.000Z`)
  assert.equal(countVacationDays(d('2026-11-19'), d('2026-11-22'), effectiveWeekendDays('5,6', [5])), 2)
  assert.equal(countVacationDays(d('2026-11-19'), d('2026-11-22'), effectiveWeekendDays(null, [5])), 3)
})

test('personal departures: 4h+ on the same day = 1 day, otherwise hours / 8', async () => {
  const { departureLeaveDays } = await import('../shared/business/calc.ts')
  assert.equal(departureLeaveDays(0), 0)
  assert.equal(departureLeaveDays(1), 0.13)
  assert.equal(departureLeaveDays(3), 0.38)
  assert.equal(departureLeaveDays(3.5), 0.44)
  assert.equal(departureLeaveDays(4), 1)
  assert.equal(departureLeaveDays(5), 1)
  assert.equal(departureLeaveDays(8), 1)
})

test('hired today cannot take a day; hired a month ago can take part of a day', async () => {
  const { accruedLeaveDays, checkBalance } = await import('../shared/business/calc.ts')
  const d = (s: string) => new Date(`${s}T00:00:00.000Z`)
  const today = accruedLeaveDays(d('2026-11-24'), d('2026-11-24'))
  assert.equal(checkBalance(today, 0, 1).ok, false)
  const monthAgo = accruedLeaveDays(d('2026-10-24'), d('2026-11-24')) // 31 days → 1.21
  assert.equal(monthAgo, 1.21)
  assert.equal(checkBalance(monthAgo, 0, 1).ok, true)
  assert.equal(checkBalance(monthAgo, 0, 2).ok, false)
})

test('unused leave rolls over into the next year only', async () => {
  const { rollOverInto } = await import('../shared/business/calc.ts')
  // 2025: earned 14, used 4 → 10 carried; 2026: earned 14, used 20 (10 carried + 10 own) → 4 carried
  const years: Record<number, { earned: number, used: number }> = { 2025: { earned: 14, used: 4 }, 2026: { earned: 14, used: 20 } }
  assert.equal(rollOverInto(2025, 2025, y => years[y]!), 0, 'first year: nothing carried in')
  assert.equal(rollOverInto(2025, 2026, y => years[y]!), 10)
  assert.equal(rollOverInto(2025, 2027, y => years[y]!), 4)
  // 2024 leaves 9 unused, 2025 uses only 5 of them → the other 4 are lost; 2026 gets 2025's own 14
  const old: Record<number, { earned: number, used: number }> = { 2024: { earned: 14, used: 5 }, 2025: { earned: 14, used: 5 } }
  assert.equal(rollOverInto(2024, 2025, y => old[y]!), 9)
  assert.equal(rollOverInto(2024, 2026, y => old[y]!), 14)
  // Nothing used for years: never more than one year's days carried
  assert.equal(rollOverInto(2020, 2026, () => ({ earned: 14, used: 0 })), 14)
})

test('leave ledger: opening days are used first and lost at the end of their year', async () => {
  const { closeLeaveYears } = await import('../shared/business/calc.ts')
  // 2026: 5 opening days, earned 14, used 3 → the 3 come from the opening, 2 opening days lost, 14 carried
  const r = closeLeaveYears(2026, 2027, () => ({ earned: 14, used: 3, opening: 5 }), new Map())
  assert.equal(r.carry, 14)
  assert.deepEqual(r.closed, [{ year: 2026, carryOut: 14, expired: 2 }])
  // Used more than the opening: the rest comes from the year's own days
  assert.equal(closeLeaveYears(2026, 2027, () => ({ earned: 14, used: 8, opening: 5 }), new Map()).carry, 11)
})

test('leave ledger: adjustments change the year\'s own days and roll over like them', async () => {
  const { closeLeaveYears } = await import('../shared/business/calc.ts')
  assert.equal(closeLeaveYears(2025, 2026, () => ({ earned: 14 + 2, used: 4 }), new Map()).carry, 12)
  assert.equal(closeLeaveYears(2025, 2026, () => ({ earned: 14 - 3, used: 4 }), new Map()).carry, 7)
  assert.equal(closeLeaveYears(2025, 2026, () => ({ earned: 2 - 5, used: 0 }), new Map()).carry, 0, 'never below zero')
})

test('leave ledger: a closed year is taken from the ledger, not recomputed', async () => {
  const { closeLeaveYears } = await import('../shared/business/calc.ts')
  const years: Record<number, { earned: number, used: number }> = { 2024: { earned: 14, used: 0 }, 2025: { earned: 14, used: 4 }, 2026: { earned: 14, used: 0 } }
  // 2026 was closed with 9 carried into 2027 (even though recomputing would give 14 now)
  const r = closeLeaveYears(2024, 2027, y => years[y]!, new Map([[2025, 14], [2027, 9]]))
  assert.equal(r.carry, 9)
  assert.deepEqual(r.closed, [], 'nothing left to compute')
  // Only 2025 closed: start there with its stored carry, compute 2025 and 2026
  const r2 = closeLeaveYears(2024, 2027, y => years[y]!, new Map([[2025, 14]]))
  assert.deepEqual(r2.closed.map(c => c.year), [2025, 2026])
  assert.equal(r2.closed[0]!.expired, 10, '14 carried in, 4 used → 10 lost')
  assert.equal(r2.carry, 14)
  // A frozen value after the target year is ignored
  assert.equal(closeLeaveYears(2024, 2025, y => years[y]!, new Map([[2027, 1]])).carry, 14)
})
