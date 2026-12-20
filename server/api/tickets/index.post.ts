import { z } from 'zod'
import { audit, notify } from '~~/server/utils/notify'
import { ticketInclude, ticketNumber } from '~~/server/utils/tickets'

const schema = z.object({
  category: z.enum(['MAINTENANCE', 'HARDWARE', 'SOFTWARE', 'NETWORK', 'OTHER']),
  description: z.string().trim().min(5).max(10000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
})

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const input = await parseBody(event, schema)
  const ticket = await prisma.ticket.create({
    data: { requesterId: actor.id, category: input.category, description: input.description, priority: input.priority },
    include: ticketInclude,
  })
  await prisma.ticketActivity.create({ data: { ticketId: ticket.id, actorId: actor.id, action: 'created', toValue: input.category } })
  await audit(actor.id, 'ticket_created', 'ticket', ticket.id, { category: input.category, priority: input.priority })

  if (input.category === 'MAINTENANCE') {
    const departments = await prisma.department.findMany({
      where: { OR: [{ nameAr: { contains: 'صيانة' } }, { nameEn: { contains: 'maintenance' } }] },
      select: { id: true },
    })
    const departmentIds = departments.map(department => department.id)
    if (departmentIds.length) {
      const recipients = await prisma.user.findMany({ where: { isActive: true, departmentId: { in: departmentIds } }, select: { id: true } })
      await notify(recipients.map(user => user.id), 'ticket_maintenance', { ticketNumber: ticketNumber(ticket.id), name: actor.name }, `/tickets?id=${ticket.id}`)
    }
  }
  return { ...ticket, ticketNumber: ticketNumber(ticket.id) }
})
