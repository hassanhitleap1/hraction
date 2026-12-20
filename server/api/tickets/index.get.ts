import { ticketInclude, ticketNumber } from '~~/server/utils/tickets'

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const tickets = await prisma.ticket.findMany({
    where: actor.role === 'IT' ? {} : { requesterId: actor.id },
    include: ticketInclude,
    orderBy: { createdAt: 'desc' },
    take: 300,
  })
  return tickets.map(ticket => ({ ...ticket, ticketNumber: ticketNumber(ticket.id) }))
})
