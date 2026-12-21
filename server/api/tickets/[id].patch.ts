import { z } from 'zod'
import { parseDateOnly } from '#shared/business/calc'
import { audit, notifyUser } from '~~/server/utils/notify'
import { ticketInclude, ticketNumber } from '~~/server/utils/tickets'

const schema = z.object({
  status: z.enum(['NEW', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED', 'REJECTED']).optional(),
  assigneeId: z.number().int().positive().nullable().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
}).refine(input => input.status !== undefined || input.assigneeId !== undefined || input.dueDate !== undefined)

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  if (actor.role !== 'IT' && actor.role !== 'DIRECTOR') fail(403, 'forbidden')
  const id = idParam(event)
  const input = await parseBody(event, schema)
  const current = await prisma.ticket.findUnique({ where: { id } })
  if (!current) fail(404, 'not_found')
  if (actor.role === 'DIRECTOR' && (actor.departmentId === null || current.departmentId !== actor.departmentId)) fail(403, 'forbidden')
  const dueDate = input.dueDate ? parseDateOnly(input.dueDate) : input.dueDate === null ? null : undefined
  if (input.dueDate && !dueDate) fail(400, 'invalid_date')
  if (input.assigneeId) {
    const assignee = await prisma.user.findFirst({ where: { id: input.assigneeId, isActive: true, departmentId: current.departmentId }, select: { id: true } })
    if (!assignee) fail(400, 'invalid_ticket_assignee')
  }

  const nextStatus = input.status ?? current.status
  const nextAssignee = input.assigneeId === undefined ? current.assigneeId : input.assigneeId
  const changes: Array<{ action: string, fromValue: string | null, toValue: string }> = []
  if (nextStatus !== current.status) changes.push({ action: 'status', fromValue: current.status, toValue: nextStatus })
  if (nextAssignee !== current.assigneeId) changes.push({ action: 'assignee', fromValue: current.assigneeId === null ? null : String(current.assigneeId), toValue: nextAssignee === null ? 'unassigned' : String(nextAssignee) })
  if (dueDate !== undefined && (current.dueDate?.toISOString().slice(0, 10) ?? null) !== (dueDate?.toISOString().slice(0, 10) ?? null)) changes.push({ action: 'dueDate', fromValue: current.dueDate?.toISOString().slice(0, 10) ?? null, toValue: dueDate?.toISOString().slice(0, 10) ?? 'cleared' })

  const updated = await prisma.$transaction(async tx => {
    const ticket = await tx.ticket.update({ where: { id }, data: { status: input.status, assigneeId: input.assigneeId, ...(dueDate !== undefined ? { dueDate } : {}) }, include: ticketInclude })
    if (changes.length) await tx.ticketActivity.createMany({ data: changes.map(change => ({ ticketId: id, actorId: actor.id, ...change })) })
    return ticket
  })
  for (const change of changes) {
    await audit(actor.id, `ticket_${change.action}_changed`, 'ticket', id, change)
    if (change.action === 'status') await notifyUser(current.requesterId, 'ticket_status', { ticketNumber: ticketNumber(id), status: change.toValue }, `/tickets?id=${id}`)
  }
  return { ...updated, ticketNumber: ticketNumber(id) }
})
