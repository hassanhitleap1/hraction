// The bell badge, checked every few seconds by the open page: how many unread, and the newest of them
// (to pop up the ones that just arrived).
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const where = { userId: user.id, readAt: null }
  const [unread, latest] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({
      where,
      orderBy: { id: 'desc' },
      take: 3,
      select: { id: true, type: true, data: true, link: true },
    }),
  ])
  return { userId: user.id, unread, latest }
})
