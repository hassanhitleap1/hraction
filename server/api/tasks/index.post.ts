import { z } from 'zod'
import { canManage, inDirectorScope } from '#shared/business/access'
import { notifyUser } from '~~/server/utils/notify'

const schema = z.object({ title: z.string().trim().min(1).max(180), description: z.string().trim().max(10000).optional().nullable(), assigneeId: z.number().int().positive().optional(), dueDate: z.string().date().optional().nullable(), estimatedHours: z.number().positive().max(1000).nullable().optional(), status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).default('TODO'), priority: z.enum(['LOW', 'NORMAL', 'HIGH']).default('NORMAL'), checklist: z.array(z.string().trim().min(1).max(180)).max(30).optional() })

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const input = await parseBody(event, schema)
  const assigneeId = actor.role === 'EMPLOYEE' ? actor.id : (input.assigneeId ?? actor.id)
  const assignee = await prisma.user.findFirst({ where: { id: assigneeId, isActive: true } })
  if (!assignee) fail(404, 'not_found')
  if (actor.id !== assignee.id && !canManage(actor.role) && !inDirectorScope(toOrgPerson(actor), toOrgPerson(assignee))) fail(403, 'forbidden')
  const task = await prisma.task.create({
    data: { title: input.title, description: input.description || null, assigneeId: assignee.id, managerId: actor.id, status: input.status, priority: input.priority, estimatedHours: input.estimatedHours ?? null, dueDate: input.dueDate ? new Date(`${input.dueDate}T00:00:00.000Z`) : null, checklist: { create: (input.checklist ?? []).map((title, sortOrder) => ({ title, sortOrder })) } },
    include: { assignee: { select: { id: true, name: true, photoUrl: true, departmentId: true, branchId: true } }, manager: { select: { id: true, name: true, photoUrl: true } } },
  })
  await notifyUser(assignee.id, 'task_assigned', { id: task.id, title: task.title, by: actor.name }, '/tasks')
  return task
})
