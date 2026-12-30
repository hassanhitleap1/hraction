import { z } from 'zod'
import { canViewAll, inDirectorScope } from '#shared/business/access'

const schema = z.object({ body: z.string().trim().min(1).max(5000) })

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const taskId = idParam(event)
  const input = await parseBody(event, schema)
  const task = await prisma.task.findUnique({ where: { id: taskId }, include: { assignee: true } })
  if (!task) fail(404, 'not_found')
  const allowed = canViewAll(actor.role) || task.assigneeId === actor.id || task.managerId === actor.id || (actor.role === 'DIRECTOR' && inDirectorScope(toOrgPerson(actor), toOrgPerson(task.assignee)))
  if (!allowed) fail(403, 'forbidden')
  const comment = await prisma.taskComment.create({ data: { taskId, authorId: actor.id, body: input.body }, include: { author: { select: { id: true, name: true, photoUrl: true } } } })
  await audit(actor.id, 'task_commented', 'task', taskId, { commentId: comment.id })
  return comment
})
