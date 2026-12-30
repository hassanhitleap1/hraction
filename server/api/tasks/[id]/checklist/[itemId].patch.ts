import { z } from 'zod'
import { canManage, inDirectorScope } from '#shared/business/access'

const schema = z.object({ isDone: z.boolean() })

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const taskId = Number(getRouterParam(event, 'id'))
  const itemId = Number(getRouterParam(event, 'itemId'))
  if (!Number.isSafeInteger(taskId) || !Number.isSafeInteger(itemId)) fail(400, 'validation_error')
  const input = await parseBody(event, schema)
  const task = await prisma.task.findUnique({ where: { id: taskId }, include: { assignee: true } })
  if (!task) fail(404, 'not_found')
  const allowed = task.assigneeId === actor.id || canManage(actor.role) || (actor.role === 'DIRECTOR' && inDirectorScope(toOrgPerson(actor), toOrgPerson(task.assignee)))
  if (!allowed) fail(403, 'forbidden')
  const item = await prisma.taskChecklistItem.findFirst({ where: { id: itemId, taskId } })
  if (!item) fail(404, 'not_found')
  return prisma.taskChecklistItem.update({ where: { id: itemId }, data: { isDone: input.isDone } })
})
