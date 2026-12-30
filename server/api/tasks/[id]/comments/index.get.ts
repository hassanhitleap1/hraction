import { canViewAll, inDirectorScope } from '#shared/business/access'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const taskId = idParam(event)
  const task = await prisma.task.findUnique({ where: { id: taskId }, include: { assignee: true } })
  if (!task) fail(404, 'not_found')
  const allowed = canViewAll(actor.role) || task.assigneeId === actor.id || task.managerId === actor.id || (actor.role === 'DIRECTOR' && inDirectorScope(toOrgPerson(actor), toOrgPerson(task.assignee)))
  if (!allowed) fail(403, 'forbidden')
  return prisma.taskComment.findMany({ where: { taskId }, include: { author: { select: { id: true, name: true, photoUrl: true } } }, orderBy: { createdAt: 'asc' }, take: 300 })
})
