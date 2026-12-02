// Monthly deductions (اقتطاعات: social security, health insurance, cafeteria…) that come off the salary every month.
// Each row is one amount for one type, valid from a start month until an optional end month ("YYYY-MM").
// A change of amount never rewrites the past: the old row ends the month before and a new one starts.
import { addMonths, toFils } from './calc'

export interface RecurringRow {
  id: number
  typeId: number
  amount: number
  startMonth: string
  endMonth: string | null
}

/** Does this row come off the salary of `month`? ("YYYY-MM" strings compare correctly as text.) */
export const isActiveIn = (row: Pick<RecurringRow, 'startMonth' | 'endMonth'>, month: string): boolean =>
  row.startMonth <= month && (row.endMonth === null || row.endMonth >= month)

export interface RecurringPlan {
  create: { typeId: number, amount: number, startMonth: string }[]
  /** Rows that stop applying: they keep their history up to `endMonth` */
  end: { id: number, endMonth: string }[]
  /** Rows that would end before they start (they never applied): deleted */
  remove: number[]
}

/**
 * What to change so that, from `fromMonth` on, the employee has exactly the `desired` types and amounts.
 * Months before `fromMonth` are left as they were.
 */
export function planRecurringChange(
  rows: RecurringRow[],
  desired: { typeId: number, amount: number }[],
  fromMonth: string,
): RecurringPlan {
  const plan: RecurringPlan = { create: [], end: [], remove: [] }
  const before = addMonths(fromMonth, -1)
  const typeIds = new Set([...rows.map(r => r.typeId), ...desired.map(d => d.typeId)])

  for (const typeId of typeIds) {
    const wanted = desired.find(d => d.typeId === typeId)
    // Rows of this type that apply in `fromMonth` or later
    const current = rows.filter(r => r.typeId === typeId && (r.endMonth === null || r.endMonth >= fromMonth))
    const [only] = current
    if (wanted && only && current.length === 1 && only.startMonth <= fromMonth && only.endMonth === null
      && toFils(only.amount) === toFils(wanted.amount)) continue

    for (const r of current) {
      if (r.startMonth >= fromMonth) plan.remove.push(r.id)
      else plan.end.push({ id: r.id, endMonth: before })
    }
    if (wanted) plan.create.push({ typeId, amount: wanted.amount, startMonth: fromMonth })
  }
  return plan
}
