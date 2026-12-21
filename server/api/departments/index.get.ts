export default defineEventHandler(async (event) => {
  await requireUser(event)
  return prisma.department.findMany({
    select: { id: true, nameAr: true, nameEn: true },
    orderBy: { sortOrder: 'asc' },
  })
})
