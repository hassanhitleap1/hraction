// One-off fix: advances approved before the "deduct from the approval month" change got their first
// installment in the NEXT month. This moves the installments of advances approved in the current month
// back by one month, so the first installment comes off this month's salary.
// Advances approved in earlier months are left alone (those salaries were already paid).
//
// Usage (DATABASE_URL set):
//   npx tsx scripts/fix-advance-start-month.ts           → dry run, shows what would change
//   npx tsx scripts/fix-advance-start-month.ts --apply   → writes the changes
// Afterwards, re-generate this month's payroll if it was already saved.

import { PrismaClient } from '@prisma/client'
import { addMonths, monthKey } from '../shared/business/calc'

const prisma = new PrismaClient()

async function main() {
  const apply = process.argv.includes('--apply')
  const thisMonth = monthKey(new Date())

  const advances = await prisma.request.findMany({
    where: { kind: 'ADVANCE', status: 'APPROVED' },
    include: { installmentRows: { orderBy: { month: 'asc' } }, user: { select: { name: true, phone: true } } },
  })

  const toFix = advances.filter((r) => {
    const approvedAt = r.hrDecidedAt ?? r.directorDecidedAt ?? r.updatedAt
    const first = r.installmentRows[0]?.month
    return monthKey(approvedAt) === thisMonth && first === addMonths(thisMonth, 1)
  })

  if (!toFix.length) {
    console.log(`Nothing to fix: no advance approved in ${thisMonth} starts in ${addMonths(thisMonth, 1)}.`)
    return
  }

  console.table(toFix.map(r => ({
    request: r.id,
    employee: `${r.user.name} (${r.user.phone})`,
    amount: Number(r.amount),
    installments: r.installmentRows.length,
    from: r.installmentRows.map(i => i.month).join(', '),
    to: r.installmentRows.map(i => addMonths(i.month, -1)).join(', '),
  })))

  if (!apply) {
    console.log('Dry run — nothing changed. Run again with --apply to write these changes.')
    return
  }

  await prisma.$transaction(
    toFix.flatMap(r => r.installmentRows.map(i =>
      prisma.advanceInstallment.update({ where: { id: i.id }, data: { month: addMonths(i.month, -1) } }),
    )),
  )
  console.log(`Moved the installments of ${toFix.length} advance(s) back one month. Re-generate the ${thisMonth} payroll if it was already saved.`)
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())
