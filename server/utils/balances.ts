import { prisma } from './prisma'
import { getSettings } from './settings'
import type { LeaveType, User } from '@prisma/client'
import { accruedLeaveDays, addMonths, annualLeaveEntitlement, closeLeaveYears, computeSalaryWithAllowances, departureLeaveDays, HOURS_PER_DAY, monthKey, parseWeekendDays, yearRange } from '#shared/business/calc'
import type { HrSettings } from '#shared/business/types'

/** Requests that count against the balance: approved ones and the ones still waiting (reserved). */
export const COUNTING_STATUSES = ['PENDING_DIRECTOR', 'PENDING_HR', 'PENDING_CEO', 'APPROVED'] as const

export interface Balance {
  /** Days (or hours) per year / month. Annual: 14, or 21 after more than 5 years of service (from the hire date). */
  allowance: number
  /** Days available so far: carried over from previous years + this year's (annual: accrued day by day; sick: full year). */
  earned: number
  /** Unused days carried over from previous years (+ the opening balance HR entered for this year) */
  carryOver: number
  /** Days HR added (+) or removed (−) for this year in the leave ledger (already inside earned) */
  adjustments: number
  used: number
  remaining: number
}

export interface Balances {
  year: number
  month: string
  annual: Balance
  sick: Balance
  hourly: Balance
  departure: Balance
  hasPendingAdvance: boolean
}

const balance = (allowance: number, used: number, earned = allowance, carryOver = 0, adjustments = 0): Balance => ({
  allowance,
  earned: Math.round((earned + carryOver) * 100) / 100,
  carryOver,
  adjustments,
  used: Math.round(used * 100) / 100,
  remaining: Math.max(0, Math.round((earned + carryOver - used) * 100) / 100),
})

/**
 * Vacation balance for the year of `ref`, personal departures are deducted from it too.
 * Nothing about the annual balance is stored: it is calculated from the hire date, the date `ref` and the requests.
 * Annual leave is earned day by day (see accruedLeaveDays): remaining = carried over + earned up to `ref` − used.
 * `excludeRequestId` lets you ignore one request (not used yet, handy for edits).
 */
export async function getBalances(
  user: Pick<User, 'id' | 'sickLeaveDays' | 'hireDate' | 'createdAt'>,
  settings: HrSettings,
  ref: Date = new Date(),
  options: { persist?: boolean } = {},
): Promise<Balances> {
  const year = ref.getUTCFullYear()
  const month = monthKey(ref)
  const y = yearRange(year)
  
  const [vacations, departures, pendingAdvance, departureOpening] = await Promise.all([
    prisma.request.groupBy({
      by: ['subtype'],
      where: {
        userId: user.id,
        kind: 'VACATION',
        status: { in: [...COUNTING_STATUSES] },
        startDate: { gte: y.start, lte: y.end },
      },
      _sum: { days: true },
    }),
    // Personal departures of the year: they are deducted from the annual leave (see departureLeaveDays)
    prisma.request.findMany({
      where: {
        userId: user.id,
        kind: 'HOURLY_LEAVE',
        subtype: 'personal',
        status: { in: [...COUNTING_STATUSES] },
        date: { gte: y.start, lte: y.end },
      },
      select: { date: true, hours: true },
    }),
    prisma.request.count({
      where: { userId: user.id, kind: 'ADVANCE', status: { in: ['PENDING_DIRECTOR', 'PENDING_HR', 'PENDING_CEO'] } },
    }),
    prisma.departureLedger.findUnique({ where: { userId_year: { userId: user.id, year } }, select: { hours: true } }),
  ])

  const usedDays = (subtype: string) => vacations.find(v => v.subtype === subtype)?._sum.days ?? 0

  // Departure hours per date → days (4h+ on the same day = 1 day, otherwise hours / 8)
  const hoursByDate = new Map<string, number>()
  for (const d of departures) {
    if (!d.date) continue
    const key = d.date.toISOString().slice(0, 10)
    hoursByDate.set(key, (hoursByDate.get(key) ?? 0) + Number(d.hours ?? 0))
  }
  let departureDays = 0
  for (const h of hoursByDate.values()) departureDays += departureLeaveDays(h)
  const departureHoursUsed = [...hoursByDate.values()].reduce((sum, h) => sum + h, 0)

  const yearly = annualLeaveEntitlement(user.hireDate, ref)
  const sickYearly = user.sickLeaveDays ?? settings.sickLeaveDays
  const carry = await getCarryOver(user, sickYearly, year, options.persist ?? true)
  const annual = balance(
    yearly,
    Number(usedDays('annual')) + departureDays,
    accruedLeaveDays(user.hireDate, ref) + carry.annual.adjustments,
    carry.annual.carry,
    carry.annual.adjustments,
  )

  return {
    year,
    month,
    annual,
    sick: balance(sickYearly, usedDays('sick'), sickYearly + carry.sick.adjustments, carry.sick.carry, carry.sick.adjustments),
    departure: balance(Number(departureOpening?.hours ?? 0), departureHoursUsed),
    // Departures come out of the annual balance: shown as hours (8 hours = 1 day)
    hourly: balance(annual.earned * HOURS_PER_DAY, annual.used * HOURS_PER_DAY),
    hasPendingAdvance: pendingAdvance > 0,
  }
}

interface CarryOver {
  /** Days carried into the year: from the year before + the opening balance HR entered for it */
  carry: number
  /** HR's adjustments of the year (±) */
  adjustments: number
}

const LEAVE_TYPES: LeaveType[] = ['ANNUAL', 'SICK']

/** First year counted in the balance: the later of the hire year and the year he was added to the system. */
export function leaveLedgerFirstYear(user: Pick<User, 'hireDate' | 'createdAt'>): number {
  return Math.max(user.hireDate?.getUTCFullYear() ?? 0, user.createdAt.getUTCFullYear())
}
const systemKey = (kind: 'carry' | 'expired', userId: number, year: number, type: LeaveType) => `${kind}:${userId}:${year}:${type}`

/**
 * Leave not used in a year is added to the next year only (see closeLeaveYears): what is still unused at the end of
 * that next year is lost. Counting starts at the later of the hire year and the year the employee was added to the
 * system, since earlier requests are not recorded here (HR enters what he had left as an OPENING in the leave ledger).
 *
 * Leave ledger (LeaveLedger): OPENING and ADJUSTMENT rows are HR's. When a year is over, its result is written once
 * as a CARRY_IN row of the next year (+ an EXPIRED row with the days that were lost) and later reads use that frozen
 * value instead of recomputing the past. No scheduled job: a year is closed the first time a balance is read after it.
 * reopenLeaveYears deletes these rows when the past changes, so they are written again with the new numbers.
 */
async function getCarryOver(
  user: Pick<User, 'id' | 'hireDate' | 'createdAt'>,
  sickYearly: number,
  year: number,
  persist: boolean,
): Promise<{ annual: CarryOver, sick: CarryOver }> {
  const ledger = await prisma.leaveLedger.findMany({
    where: { userId: user.id, year: { lte: year } },
    select: { year: true, leaveType: true, kind: true, days: true },
  })
  const sum = (type: LeaveType, kind: string, y: number) =>
    ledger.filter(e => e.leaveType === type && e.kind === kind && e.year === y).reduce((n, e) => n + Number(e.days), 0)
  const frozen = (type: LeaveType) =>
    new Map(ledger.filter(e => e.leaveType === type && e.kind === 'CARRY_IN').map(e => [e.year, Number(e.days)]))

  const startYear = leaveLedgerFirstYear(user)
  const result = (type: LeaveType, carried: number): CarryOver => ({
    carry: Math.round((carried + sum(type, 'OPENING', year)) * 100) / 100,
    adjustments: sum(type, 'ADJUSTMENT', year),
  })
  if (startYear >= year) return { annual: result('ANNUAL', 0), sick: result('SICK', 0) }

  const from = yearRange(startYear).start
  const before = yearRange(year).start
  const [vacations, departures] = await Promise.all([
    prisma.request.findMany({
      where: { userId: user.id, kind: 'VACATION', status: { in: [...COUNTING_STATUSES] }, startDate: { gte: from, lt: before } },
      select: { subtype: true, startDate: true, days: true },
    }),
    prisma.request.findMany({
      where: { userId: user.id, kind: 'HOURLY_LEAVE', subtype: 'personal', status: { in: [...COUNTING_STATUSES] }, date: { gte: from, lt: before } },
      select: { date: true, hours: true },
    }),
  ])
  const usedAnnual = new Map<number, number>()
  const usedSick = new Map<number, number>()
  const add = (m: Map<number, number>, y: number, n: number) => m.set(y, (m.get(y) ?? 0) + n)
  for (const v of vacations) {
    if (v.startDate) add(v.subtype === 'sick' ? usedSick : usedAnnual, v.startDate.getUTCFullYear(), Number(v.days ?? 0))
  }
  const hoursByDate = new Map<string, number>()
  for (const d of departures) {
    if (d.date) hoursByDate.set(d.date.toISOString().slice(0, 10), (hoursByDate.get(d.date.toISOString().slice(0, 10)) ?? 0) + Number(d.hours ?? 0))
  }
  for (const [date, h] of hoursByDate) add(usedAnnual, Number(date.slice(0, 4)), departureLeaveDays(h))

  const annual = closeLeaveYears(startYear, year, y => ({
    earned: accruedLeaveDays(user.hireDate, new Date(Date.UTC(y, 11, 31))) + sum('ANNUAL', 'ADJUSTMENT', y),
    used: usedAnnual.get(y) ?? 0,
    opening: sum('ANNUAL', 'OPENING', y),
  }), frozen('ANNUAL'))
  const sick = closeLeaveYears(startYear, year, y => ({
    earned: sickYearly + sum('SICK', 'ADJUSTMENT', y),
    used: usedSick.get(y) ?? 0,
    opening: sum('SICK', 'OPENING', y),
  }), frozen('SICK'))

  // Freeze the years that are really over (not the ones before a future date someone asked about)
  if (persist) {
    const thisYear = new Date().getUTCFullYear()
    const rows = LEAVE_TYPES.flatMap(type => (type === 'ANNUAL' ? annual : sick).closed
      .filter(c => c.year < thisYear)
      .flatMap(c => [
        { userId: user.id, year: c.year + 1, leaveType: type, kind: 'CARRY_IN' as const, days: c.carryOut, systemKey: systemKey('carry', user.id, c.year + 1, type) },
        { userId: user.id, year: c.year, leaveType: type, kind: 'EXPIRED' as const, days: c.expired, systemKey: systemKey('expired', user.id, c.year, type) },
      ]))
    if (rows.length) {
      await prisma.leaveLedger.createMany({ data: rows, skipDuplicates: true })
        .catch(e => console.error('Could not close the leave years:', e))
    }
  }

  return { annual: result('ANNUAL', annual.carry), sick: result('SICK', sick.carry) }
}

/**
 * The past changed (a request of an old year, an adjustment, the hire date…): forget the frozen year-end results
 * from `fromYear` on, so they are calculated and written again on the next read. fromYear 0 = all of them.
 */
export async function reopenLeaveYears(userId: number, fromYear = 0) {
  await prisma.leaveLedger.deleteMany({
    where: {
      userId,
      OR: [
        { kind: 'CARRY_IN', year: { gt: fromYear } },
        { kind: 'EXPIRED', year: { gte: fromYear } },
      ],
    },
  })
}

/** A leave request of a closed year changed: reopen from its year (nothing to do for this year's requests). */
export async function reopenForRequest(request: { userId: number, kind: string, subtype: string | null, startDate: Date | null, date: Date | null }) {
  const day = request.kind === 'VACATION' ? request.startDate : request.kind === 'HOURLY_LEAVE' && request.subtype === 'personal' ? request.date : null
  if (day && day.getUTCFullYear() < new Date().getUTCFullYear()) await reopenLeaveYears(request.userId, day.getUTCFullYear())
}

/** The monthly deductions (RecurringDeduction rows) that come off the salary of `month`, with their type names. */
export async function recurringFor(userIds: number[], month: string) {
  const rows = await prisma.recurringDeduction.findMany({
    where: { userId: { in: userIds }, startMonth: { lte: month }, OR: [{ endMonth: null }, { endMonth: { gte: month } }] },
    include: { type: true },
    orderBy: [{ type: { sortOrder: 'asc' } }, { typeId: 'asc' }],
  })
  return rows.map(r => ({
    userId: r.userId,
    typeId: r.typeId,
    nameAr: r.type.nameAr,
    nameEn: r.type.nameEn,
    amount: Number(r.amount),
  }))
}

/** Monthly allowances active in a month; historical rows stay active only for their original months. */
export async function allowancesFor(userIds: number[], month: string) {
  if (!userIds.length) return []
  const rows = await prisma.employeeAllowance.findMany({
    where: { userId: { in: userIds }, startMonth: { lte: month }, OR: [{ endMonth: null }, { endMonth: { gte: month } }] },
    include: { type: true },
    orderBy: [{ type: { sortOrder: 'asc' } }, { typeId: 'asc' }],
  })
  return rows.map(row => ({ id: row.id, typeId: row.typeId, userId: row.userId, nameAr: row.type.nameAr, nameEn: row.type.nameEn, amount: Number(row.amount) }))
}

/** Salary of a month: base − advance installments − monthly deductions − applied one-time deductions. */
export async function getSalary(user: Pick<User, 'id' | 'baseSalary' | 'workStartTime' | 'workEndTime' | 'weekendDays'>, month: string) {
  const monthStart = new Date(`${month}-01T00:00:00.000Z`)
  const monthEnd = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1))
  const [installments, deductions, recurring, allowances, settings, attendance] = await Promise.all([
    prisma.advanceInstallment.findMany({ where: { userId: user.id, month }, select: { amount: true } }),
    prisma.deduction.findMany({ where: { userId: user.id, month, status: 'APPLIED' }, select: { amount: true } }),
    recurringFor([user.id], month),
    allowancesFor([user.id], month),
    getSettings(),
    user.workStartTime && user.workEndTime
      ? prisma.attendanceRecord.findMany({
          where: { userId: user.id, date: { gte: monthStart, lt: monthEnd } },
          include: { breaks: true },
        })
      : Promise.resolve([]),
  ])
  const weekendDays = parseWeekendDays(user.weekendDays) ?? settings.weekendDays
  const overtimeMinutesByRate = attendance.reduce((total, day) => {
    if (!day.checkOutAt) return total
    const grossMinutes = (day.checkOutAt.getTime() - day.checkInAt.getTime()) / 60_000
    const breakMinutes = day.breaks.reduce((sum, item) => sum + ((item.endedAt ?? day.checkOutAt!).getTime() - item.startedAt.getTime()) / 60_000, 0)
    const workedMinutes = Math.max(0, grossMinutes - breakMinutes)
    const isWeeklyDayOff = weekendDays.includes(day.date.getUTCDay())
    const extra = isWeeklyDayOff ? workedMinutes : Math.max(0, workedMinutes - settings.dailyWorkHours * 60)
    if (!extra) return total
    const multiplier = isWeeklyDayOff ? settings.holidayOvertimeMultiplier : settings.overtimeMultiplier
    return { minutes: total.minutes + extra, weighted: total.weighted + extra * multiplier }
  }, { minutes: 0, weighted: 0 })
  const overtimeHours = Math.round(overtimeMinutesByRate.minutes / 60 * 100) / 100
  const overtimeAmount = Math.round((Number(user.baseSalary) / settings.monthlyWorkHours * overtimeMinutesByRate.weighted / 60) * 1000) / 1000
  const base = computeSalaryWithAllowances(
    Number(user.baseSalary), allowances.map(a => a.amount), installments.map(i => Number(i.amount)),
    deductions.map(d => Number(d.amount)), recurring.map(r => r.amount),
  )
  return {
    month,
    ...base,
    overtimeHours,
    overtimeAmount,
    grossSalary: Math.round((base.grossSalary + overtimeAmount) * 1000) / 1000,
    net: Math.round((base.net + overtimeAmount) * 1000) / 1000,
    /** What the monthly deductions are made of (for the salary slip) */
    recurringItems: recurring.map(({ userId: _userId, ...item }) => item),
    allowanceItems: allowances.map(({ userId: _userId, ...item }) => item),
  }
}
