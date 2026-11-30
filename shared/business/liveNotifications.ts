// Live notifications: the open page asks the server every few seconds (shared hosting has no WebSockets),
// and shows the notifications that arrived since the previous check.

export const POLL_SECONDS = 15

export interface SeenNotifications {
  userId: number
  lastId: number
}

/**
 * Which of the `unread` notifications are new since `seen`? Ids only grow, so anything above the last id is new.
 * The first check of a user (`seen` empty or someone else's) only remembers where we are.
 */
export function pickNewNotifications<T extends { id: number }>(
  seen: SeenNotifications | null,
  userId: number,
  unread: T[],
): { fresh: T[], seen: SeenNotifications } {
  const known = seen?.userId === userId ? seen.lastId : null
  const fresh = known === null ? [] : unread.filter(n => n.id > known).sort((a, b) => a.id - b.id)
  return { fresh, seen: { userId, lastId: Math.max(known ?? 0, ...unread.map(n => n.id)) } }
}
