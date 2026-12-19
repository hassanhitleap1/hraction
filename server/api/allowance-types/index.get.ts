// Reusable monthly allowance names, ordered for dropdowns.
export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  if (actor.role === 'EMPLOYEE') fail(403, 'forbidden')
  const types = await prisma.allowanceType.findMany({
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    include: { _count: { select: { items: true } } },
  })
  return types.map(type => ({
    id: type.id,
    nameAr: type.nameAr,
    nameEn: type.nameEn,
    defaultAmount: Number(type.defaultAmount),
    used: type._count.items,
  }))
})
