export default defineEventHandler(async (event) => {
  await requireManager(event)
  return prisma.offboardingCase.findMany({ include: { user: { select: { id: true, name: true, position: true, isActive: true } }, checklist: { orderBy: { sortOrder: 'asc' } } }, orderBy: { updatedAt: 'desc' }, take: 300 })
})
