// Departments (with their branches) and roles, in Arabic and English.
import { ROLES } from '#shared/business/org'

export default defineEventHandler(async (event) => {
  await requireUser(event, { allowSetup: true })
  const departments = await prisma.department.findMany({
    orderBy: { sortOrder: 'asc' },
    include: { branches: { orderBy: { sortOrder: 'asc' } } },
  })
  return {
    departments: departments.map(d => ({
      ...serializeDepartment(d)!,
      branches: d.branches.map(b => serializeBranch(b)!),
    })),
    roles: ROLES,
    // Default yearly sick days (used to preview a new employee's balance). Annual days come from the hire date.
    defaults: await getSettings().then(s => ({ sickLeaveDays: s.sickLeaveDays })),
  }
})
