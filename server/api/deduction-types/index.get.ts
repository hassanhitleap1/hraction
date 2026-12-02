// The kinds of monthly deduction (social security, health insurance, cafeteria…), with how many employees have each.
export default defineEventHandler(async (event) => {
  await requireRole(event, ['HR', 'IT', 'CEO'])
  const types = await prisma.deductionType.findMany({
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    include: { _count: { select: { items: true } } },
  })
  return types.map(t => ({
    id: t.id,
    nameAr: t.nameAr,
    nameEn: t.nameEn,
    defaultAmount: Number(t.defaultAmount),
    used: t._count.items,
  }))
})
