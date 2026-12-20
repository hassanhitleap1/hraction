import { ticketInclude, ticketNumber } from '~~/server/utils/tickets'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = idParam(event)
  const ticket = await prisma.ticket.findUnique({ where: { id }, include: ticketInclude })
  if (!ticket) fail(404, 'not_found')
  if (actor.role !== 'IT' && ticket.requesterId !== actor.id) fail(403, 'forbidden')
  return { ...ticket, ticketNumber: ticketNumber(ticket.id) }
})
