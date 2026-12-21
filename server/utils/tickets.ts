import type { Prisma } from '@prisma/client'

export const ticketInclude = {
  department: { select: { id: true, nameAr: true, nameEn: true } },
  requester: { select: { id: true, name: true, department: { select: { id: true, nameAr: true, nameEn: true } }, branch: { select: { id: true, nameAr: true, nameEn: true } } } },
  assignee: { select: { id: true, name: true } },
  activities: { include: { actor: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' as const } },
} satisfies Prisma.TicketInclude

export function ticketNumber(id: number) {
  return `TKT-${String(id).padStart(6, '0')}`
}
