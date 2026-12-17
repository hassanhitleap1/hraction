import { canManage, inDirectorScope } from '#shared/business/access'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = idParam(event)
  const task = await prisma.task.findUnique({ where: { id }, include: { assignee: true } })
  if (!task) fail(404, 'not_found')
  const canManageTask = canManage(actor.role) || (
    task.managerId === actor.id && (
      task.assigneeId === actor.id ||
      (actor.role === 'DIRECTOR' && inDirectorScope(toOrgPerson(actor), toOrgPerson(task.assignee)))
    )
  )
  if (!canManageTask) fail(403, 'forbidden')
  await prisma.task.delete({ where: { id } })
  return { ok: true }
})
