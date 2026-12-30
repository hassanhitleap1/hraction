import { z } from 'zod'
import { canManage, inDirectorScope } from '#shared/business/access'
import { notifyUser } from '~~/server/utils/notify'

const schema = z.object({ title: z.string().trim().min(1).max(180).optional(), description: z.string().trim().max(10000).nullable().optional(), assigneeId: z.number().int().positive().optional(), dueDate: z.string().date().nullable().optional(), estimatedHours: z.number().positive().max(1000).nullable().optional(), status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional(), priority: z.enum(['LOW', 'NORMAL', 'HIGH']).optional() })

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = idParam(event)
  const task = await prisma.task.findUnique({ where: { id }, include: { assignee: true } })
  if (!task) fail(404, 'not_found')
  const input = await parseBody(event, schema)
  const canManageTask = canManage(actor.role) || (task.managerId === actor.id && (task.assigneeId === actor.id || (actor.role === 'DIRECTOR' && inDirectorScope(toOrgPerson(actor), toOrgPerson(task.assignee)))))
  if (!canManageTask) {
    if (task.assigneeId !== actor.id || Object.keys(input).some(k => k !== 'status')) fail(403, 'forbidden')
  }
  let assigneeId = task.assigneeId
  if (input.assigneeId !== undefined) {
    const assignee = await prisma.user.findFirst({ where: { id: input.assigneeId, isActive: true } })
    if (!assignee) fail(404, 'not_found')
    if (!canManage(actor.role) && !inDirectorScope(toOrgPerson(actor), toOrgPerson(assignee))) fail(403, 'forbidden')
    assigneeId = assignee.id
  }
  const updated = await prisma.task.update({ where: { id }, data: { ...input, assigneeId, dueDate: input.dueDate === undefined ? undefined : input.dueDate ? new Date(`${input.dueDate}T00:00:00.000Z`) : null }, include: { assignee: { select: { id: true, name: true, photoUrl: true, departmentId: true, branchId: true } }, manager: { select: { id: true, name: true, photoUrl: true } }, checklist: { orderBy: { sortOrder: 'asc' } } } })
  if (assigneeId !== task.assigneeId) {
    await notifyUser(assigneeId, 'task_assigned', { id: updated.id, title: updated.title, by: actor.name }, '/tasks')
  }
  return updated
})
