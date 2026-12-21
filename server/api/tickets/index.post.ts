import { z } from 'zod'
import { audit, notify } from '~~/server/utils/notify'
import { ticketInclude, ticketNumber } from '~~/server/utils/tickets'
import { parseDateOnly } from '#shared/business/calc'

const schema = z.object({
  category: z.enum(['MAINTENANCE', 'HARDWARE', 'SOFTWARE', 'NETWORK', 'OTHER']),
  description: z.string().trim().min(5).max(10000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  departmentId: z.number().int().positive(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
})

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const input = await parseBody(event, schema)
  const department = await prisma.department.findUnique({ where: { id: input.departmentId }, select: { id: true } })
  if (!department) fail(400, 'invalid_ticket_department')
  if (actor.role === 'DIRECTOR' && actor.departmentId !== input.departmentId) fail(403, 'forbidden')
  const dueDate = input.dueDate ? parseDateOnly(input.dueDate) : null
  if (input.dueDate && !dueDate) fail(400, 'invalid_date')
  const ticket = await prisma.ticket.create({
    data: { requesterId: actor.id, departmentId: input.departmentId, dueDate, category: input.category, description: input.description, priority: input.priority },
    include: ticketInclude,
  })
  await prisma.ticketActivity.create({ data: { ticketId: ticket.id, actorId: actor.id, action: 'created', toValue: input.category } })
  await audit(actor.id, 'ticket_created', 'ticket', ticket.id, { category: input.category, departmentId: input.departmentId, priority: input.priority, dueDate: input.dueDate ?? null })

  const recipients = await prisma.user.findMany({ where: { isActive: true, departmentId: input.departmentId, id: { not: actor.id } }, select: { id: true } })
  await notify(recipients.map(user => user.id), 'ticket_department', { ticketNumber: ticketNumber(ticket.id), name: actor.name }, `/tickets?id=${ticket.id}`)
  return { ...ticket, ticketNumber: ticketNumber(ticket.id) }
})
