// Date, money, balance and payroll calculations.
// All dates are handled as calendar dates in UTC ("YYYY-MM-DD") to avoid timezone drift.
// Money is calculated in fils (1 JOD = 1000 fils) to avoid floating-point errors.

// ---------- Dates ----------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

/** Parses "YYYY-MM-DD" into a UTC Date, or null if invalid. */
export function parseDateOnly(value: string): Date | null {
  if (!DATE_RE.test(value)) return null
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime())) return null
  // Reject impossible dates such as 2026-02-30
  return date.toISOString().slice(0, 10) === value ? date : null
}

export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export const isValidTime = (value: string): boolean => TIME_RE.test(value)
export const isValidMonth = (value: string): boolean => MONTH_RE.test(value)

/** "YYYY-MM" of a date (UTC). */
export function monthKey(date: Date): string {
  return date.toISOString().slice(0, 7)
}

/** Adds `n` months to a "YYYY-MM" key. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const total = y * 12 + (m - 1) + n
  const year = Math.floor(total / 12)
  const mon = (total % 12) + 1
  return `${year}-${String(mon).padStart(2, '0')}`
}

/** First and last day of a "YYYY-MM" month as UTC dates. */
export function monthRange(month: string): { start: Date, end: Date } {
  const start = new Date(`${month}-01T00:00:00.000Z`)
  const next = new Date(`${addMonths(month, 1)}-01T00:00:00.000Z`)
  return { start, end: new Date(next.getTime() - 86_400_000) }
}

/** Jan 1 – Dec 31 of a year as UTC dates. */
export function yearRange(year: number): { start: Date, end: Date } {
  return { start: new Date(Date.UTC(year, 0, 1)), end: new Date(Date.UTC(year, 11, 31)) }
}

/**
 * Number of vacation days between two dates (inclusive), not counting weekend days.
 * weekendDays: 0 = Sunday … 6 = Saturday (Jordan: Friday = 5).
 */
export function countVacationDays(start: Date, end: Date, weekendDays: number[] = []): number {
  if (end.getTime() < start.getTime()) return 0
  let count = 0
  for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
    if (!weekendDays.includes(new Date(t).getUTCDay())) count++
  }
  return count
}

export function timeToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number) as [number, number]
  return h * 60 + m
}

/** Hours between two "HH:mm" times on the same day (rounded to 2 decimals). Returns 0 if `to` is not after `from`. */
export function hoursBetween(from: string, to: string): number {
  const diff = timeToMinutes(to) - timeToMinutes(from)
  return diff > 0 ? Math.round((diff / 60) * 100) / 100 : 0
}

// ---------- Money ----------

export const toFils = (jod: number | string): number => Math.round(Number(jod) * 1000)
export const fromFils = (fils: number): number => fils / 1000

export function sumMoney(values: Array<number | string>): number {
  return fromFils(values.reduce<number>((acc, v) => acc + toFils(v), 0))
}

/**
 * Splits an advance into equal monthly installments starting at `firstMonth`.
 * Any rounding remainder is added to the last installment, so the total is exact.
 */
export function installmentPlan(amount: number, count: number, firstMonth: string): { month: string, amount: number }[] {
  const n = Math.max(1, Math.floor(count))
  const total = toFils(amount)
  const each = Math.floor(total / n)
  return Array.from({ length: n }, (_, i) => ({
    month: addMonths(firstMonth, i),
    amount: fromFils(i === n - 1 ? total - each * (n - 1) : each),
  }))
}

// ---------- Balances ----------

export interface BalanceCheck {
  ok: boolean
  remaining: number
}

/** Can the employee take `requested` more units (days or hours) given the allowance and what is already used/reserved? */
export function checkBalance(allowance: number, used: number, requested: number): BalanceCheck {
  const remaining = Math.max(0, Math.round((allowance - used) * 100) / 100)
  return { ok: requested > 0 && requested <= remaining, remaining }
}

// ---------- Payroll ----------

export interface SalaryBreakdown {
  baseSalary: number
  advances: number
  deductions: number
  /** Monthly deductions (social security, insurance, cafeteria…) — see recurring.ts */
  recurring: number
  net: number
}

export interface SalaryWithAllowances extends SalaryBreakdown {
  allowances: number
  grossSalary: number
}

/** Gross salary includes the employee's base salary and recurring allowances, before deductions. */
export function computeSalaryWithAllowances(
  baseSalary: number | string,
  allowances: Array<number | string>,
  advanceInstallments: Array<number | string>,
  deductions: Array<number | string>,
  recurring: Array<number | string> = [],
): SalaryWithAllowances {
  const base = toFils(baseSalary)
  const extra = allowances.reduce<number>((sum, value) => sum + toFils(value), 0)
  const breakdown = computeSalary(fromFils(base + extra), advanceInstallments, deductions, recurring)
  return {
    ...breakdown,
    baseSalary: fromFils(base),
    allowances: fromFils(extra),
    grossSalary: fromFils(base + extra),
  }
}

/** Net salary = base − advance installments − monthly deductions − applied one-time deductions of the month. */
export function computeSalary(
  baseSalary: number | string,
  advanceInstallments: Array<number | string>,
  deductions: Array<number | string>,
  recurring: Array<number | string> = [],
): SalaryBreakdown {
  const base = toFils(baseSalary)
  const adv = advanceInstallments.reduce<number>((a, v) => a + toFils(v), 0)
  const ded = deductions.reduce<number>((a, v) => a + toFils(v), 0)
  const rec = recurring.reduce<number>((a, v) => a + toFils(v), 0)
  return {
    baseSalary: fromFils(base),
    advances: fromFils(adv),
    deductions: fromFils(ded),
    recurring: fromFils(rec),
    net: fromFils(base - adv - ded - rec),
  }
}

// ---------- Annual leave ----------

/** Yearly annual-leave days: 14 for up to 5 years of service, 21 once he has MORE than 5 years since the hire date. */
export const ANNUAL_LEAVE_DAYS = 14
export const ANNUAL_LEAVE_DAYS_SENIOR = 21
export const SENIOR_SERVICE_YEARS = 5

const DAY_MS = 86_400_000

/** First day on which he has more than 5 years of service (the day after the 5th anniversary of the hire date). */
export function seniorFrom(hireDate: Date): Date {
  const anniversary = new Date(Date.UTC(hireDate.getUTCFullYear() + SENIOR_SERVICE_YEARS, hireDate.getUTCMonth(), hireDate.getUTCDate()))
  return new Date(anniversary.getTime() + DAY_MS)
}

/** Yearly annual-leave days that apply on `on`, from the hire date (no hire date = 14). */
export function annualLeaveEntitlement(hireDate: Date | null, on: Date): number {
  return hireDate && on.getTime() >= seniorFrom(hireDate).getTime() ? ANNUAL_LEAVE_DAYS_SENIOR : ANNUAL_LEAVE_DAYS
}

/** Days from `start` to `end` (inclusive, same year) counted with 30-day months (day 31 counts as day 30). */
function days360(start: Date, end: Date): number {
  if (end.getTime() < start.getTime()) return 0
  const day30 = (d: Date) => Math.min(d.getUTCDate(), 30)
  const days = (end.getUTCMonth() - start.getUTCMonth()) * 30 + (day30(end) - day30(start)) + 1
  return Math.min(360, Math.max(0, days))
}

/**
 * Annual-leave days earned so far in `ref`'s year (accrual), calculated — never stored.
 * Every day of work earns  yearlyDays / 12 months / 30 days, where yearlyDays = 14, or 21 for the days after he
 * passed 5 years of service. Counting starts on Jan 1 of `ref`'s year, or on the hire date if he was hired later
 * that year, and runs up to `ref` (inclusive).
 * Example: 14 days/year, hired 2026-11-21, today 2026-11-25 → 5 days × 14/360 = 0.19 days.
 */
export function accruedLeaveDays(hireDate: Date | null, ref: Date): number {
  const year = ref.getUTCFullYear()
  let start = new Date(Date.UTC(year, 0, 1))
  if (hireDate && hireDate.getTime() > start.getTime()) start = hireDate
  if (start.getTime() > ref.getTime()) return 0

  const total = days360(start, ref)
  let junior = total
  if (hireDate) {
    const senior = seniorFrom(hireDate)
    if (senior.getTime() <= start.getTime()) junior = 0
    else if (senior.getTime() <= ref.getTime()) junior = days360(start, new Date(senior.getTime() - DAY_MS))
  }
  const seniorDays = total - junior
  return Math.round(((junior * ANNUAL_LEAVE_DAYS + seniorDays * ANNUAL_LEAVE_DAYS_SENIOR) / 360) * 100) / 100
}

/**
 * Unused leave of a year moves to the NEXT year only; it is lost if it is not used during that year
 * (a balance never lasts more than one year after the year it was earned in).
 * Days taken in a year use the carried-over days first, then that year's own days.
 * Each year: leftover = max(0, earned − max(0, used − carriedIn)). `yearOf(y)` gives that year's earned and used days.
 */
export function rollOverInto(
  startYear: number,
  targetYear: number,
  yearOf: (year: number) => { earned: number, used: number },
): number {
  return closeLeaveYears(startYear, targetYear, yearOf, new Map()).carry
}

const round2 = (n: number) => Math.round(n * 100) / 100

export interface LeaveYearInput {
  /** The year's own days (adjustments included) */
  earned: number
  used: number
  /** Days carried in from before the system (an OPENING entry): used first, lost at the end of the year */
  opening?: number
}

export interface ClosedLeaveYear {
  year: number
  /** Days moved into year + 1 */
  carryOut: number
  /** Days carried into this year (from the year before, or the opening balance) that were not used and are lost */
  expired: number
}

/**
 * The same roll-over rule as rollOverInto, for the leave ledger: carried-in days (from the year before + the opening
 * balance) are used first and lost at the end of the year; the year's own unused days move to the next year.
 * `frozen` maps a year to the days already stored as carried INTO it (a closed year): the calculation starts from the
 * latest one instead of recomputing older years. Returns the days carried into `targetYear` and the years it computed.
 */
export function closeLeaveYears(
  startYear: number,
  targetYear: number,
  yearOf: (year: number) => LeaveYearInput,
  frozen: Map<number, number>,
): { carry: number, closed: ClosedLeaveYear[] } {
  let from = startYear
  let carry = 0
  for (const [year, days] of frozen) {
    if (year > from && year <= targetYear) {
      from = year
      carry = days
    }
  }
  const closed: ClosedLeaveYear[] = []
  for (let y = from; y < targetYear; y++) {
    const { earned, used, opening = 0 } = yearOf(y)
    const carriedIn = carry + opening
    const fromOwn = Math.max(0, used - carriedIn)
    carry = Math.max(0, round2(earned - fromOwn))
    closed.push({ year: y, carryOut: carry, expired: Math.max(0, round2(carriedIn - used)) })
  }
  return { carry, closed }
}

export const HOURS_PER_DAY = 8
/** Hours taken on the same day from which a personal departure (مغادرة) counts as a full day of leave. */
export const FULL_DAY_DEPARTURE_HOURS = 4

/**
 * Annual-leave days that a personal departure costs, given ALL his departure hours on one date:
 * 4 hours or more on the same day = one full day; less than that = hours / 8 (every 8 hours add up to a day).
 */
export function departureLeaveDays(hoursOnDay: number): number {
  if (hoursOnDay <= 0) return 0
  if (hoursOnDay >= FULL_DAY_DEPARTURE_HOURS) return 1
  return Math.round((hoursOnDay / HOURS_PER_DAY) * 100) / 100
}

/**
 * Weekly days off stored on an employee ("5,6"; "" = works every day; null = use the company setting).
 * Days: 0 = Sunday … 6 = Saturday.
 */
export function parseWeekendDays(value: string | null | undefined): number[] | null {
  if (value === null || value === undefined) return null
  return [...new Set(value.split(',').filter(Boolean).map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
}

export function formatWeekendDays(days: number[] | null | undefined): string | null {
  if (days === null || days === undefined) return null
  return [...new Set(days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort().join(',')
}

/** The days off that apply to this employee: his own if HR set them, otherwise the company's. */
export function effectiveWeekendDays(userValue: string | null | undefined, companyDays: number[]): number[] {
  return parseWeekendDays(userValue) ?? companyDays
}
