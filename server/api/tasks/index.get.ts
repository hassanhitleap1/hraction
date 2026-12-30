import { canViewAll, inDirectorScope } from '#shared/business/access'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const tasks = await prisma.task.findMany({
    where: canViewAll(actor.role) ? {} : actor.role === 'DIRECTOR'
      ? { OR: [{ assigneeId: actor.id }, { assignee: { departmentId: actor.departmentId, ...(actor.branchId ? { branchId: actor.branchId } : {}) } }] }
      : { assigneeId: actor.id },
    include: { assignee: { select: { id: true, name: true, photoUrl: true, departmentId: true, branchId: true } }, manager: { select: { id: true, name: true, photoUrl: true } }, checklist: { orderBy: { sortOrder: 'asc' } } },
    orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
    take: 500,
  })
  return tasks.filter(t => canViewAll(actor.role) || t.assigneeId === actor.id || inDirectorScope(toOrgPerson(actor), { id: t.assignee.id, role: 'EMPLOYEE', departmentId: t.assignee.departmentId, branchId: t.assignee.branchId }))
})
