import { prisma } from './prisma'
import { sendPush, type PushResult } from './push'
import type { Prisma, Role } from '@prisma/client'

/**
 * Notification types — each one has a translation under `notifications.types.<type>` (ar.json / en.json).
 *  request_submitted          → current approver: someone submitted a request
 *  request_awaiting_hr        → HR: the director approved, HR decision needed (legacy)
 *  request_awaiting_ceo       -> CEO: advance submitted, or director approved leave
 *  request_hr_approved        -> legacy employee notification from the previous advance flow
 *  request_director_approved  → employee: director approved, leave is waiting for CEO
 *  request_approved           → employee: final approval
 *  request_observer_approved  -> HR: leave or advance was approved, for information only
 *  request_observer_rejected  -> HR: leave or advance was rejected, for information only
 *  request_observer_waiting_ceo → HR: director approved leave, waiting for CEO, for information only
 *  request_rejected           → employee: rejected
 *  deduction_pending          → HR: a director recorded a deduction to review
 *  deduction_applied          → employee: a deduction was applied to his salary
 *  deduction_rejected         → director: HR rejected his deduction
 */
export type NotificationType =
  | 'request_submitted'
  | 'request_awaiting_hr'
  | 'request_awaiting_ceo'
  | 'request_hr_approved'
  | 'request_director_approved'
  | 'request_approved'
  | 'request_observer_approved'
  | 'request_observer_rejected'
  | 'request_observer_waiting_ceo'
  | 'request_rejected'
  | 'deduction_pending'
  | 'deduction_applied'
  | 'deduction_rejected'
  | 'registration_pending' // HR: someone registered and waits for activation
  | 'announcement' // everyone in the audience: HR / IT published an announcement (تعميم)
  | 'document_added' // employee: HR / IT attached a document (ملحق) to his file
  | 'task_assigned' // employee: a task was assigned to him
  | 'ticket_maintenance' // maintenance department: a maintenance ticket was submitted
  | 'ticket_department' // selected department: a ticket was submitted
  | 'ticket_status' // employee: IT changed the ticket status
  | 'custody_assigned' // employee and HR: equipment was assigned
  | 'custody_accepted' // HR: employee confirmed receipt
  | 'custody_returned' // employee and HR: equipment was returned
  | 'push_test' // the user asked for a test notification on his devices

/**
 * Saves a notification for each user (the bell in the site) and pushes it to their phones / browsers.
 * Works for one user or a whole group. The push is not awaited, so a slow or failing Firebase never
 * delays or breaks the HR action itself — use notifyAndWait when the delivery result is needed.
 */
export async function notify(
  userIds: number[],
  type: NotificationType,
  data: Prisma.InputJsonValue,
  link?: string,
) {
  const unique = await saveNotifications(userIds, type, data, link)
  if (!unique.length) return
  void sendPush(unique, type, data, link).catch(e => console.error('Push notification failed:', e))
}

/** Same as notify, but waits for Firebase and returns what happened on the devices. */
export async function notifyAndWait(
  userIds: number[],
  type: NotificationType,
  data: Prisma.InputJsonValue,
  link?: string,
): Promise<PushResult> {
  const unique = await saveNotifications(userIds, type, data, link)
  return sendPush(unique, type, data, link)
}

/** One user. */
export function notifyUser(userId: number, type: NotificationType, data: Prisma.InputJsonValue, link?: string) {
  return notify([userId], type, data, link)
}

/** Every active user with one of these roles (for example ['HR'] or ['HR', 'IT']). */
export async function notifyRoles(roles: Role[], type: NotificationType, data: Prisma.InputJsonValue, link?: string) {
  const users = await prisma.user.findMany({ where: { role: { in: roles }, isActive: true }, select: { id: true } })
  return notify(users.map(u => u.id), type, data, link)
}

/** HR follows leave and advance outcomes without being an approver. */
export async function notifyRequestObservers(excludeUserIds: number[], type: NotificationType, data: Prisma.InputJsonValue, link?: string, roles: Role[] = ['HR', 'CEO']) {
  const users = await prisma.user.findMany({
    where: { role: { in: roles }, isActive: true, id: { notIn: excludeUserIds } },
    select: { id: true },
  })
  return notify(users.map(user => user.id), type, data, link)
}

/** Every active user. */
export async function notifyEveryone(type: NotificationType, data: Prisma.InputJsonValue, link?: string) {
  const users = await prisma.user.findMany({ where: { isActive: true }, select: { id: true } })
  return notify(users.map(u => u.id), type, data, link)
}

async function saveNotifications(userIds: number[], type: NotificationType, data: Prisma.InputJsonValue, link?: string) {
  const unique = [...new Set(userIds)]
  if (unique.length) {
    await prisma.notification.createMany({
      data: unique.map(userId => ({ userId, type, data, link: link ?? null })),
    })
  }
  return unique
}

/** Active HR users (they receive HR notifications). */
export async function hrUserIds(excludeId?: number): Promise<number[]> {
  const users = await prisma.user.findMany({
    where: { role: 'HR', isActive: true, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  })
  return users.map(u => u.id)
}

export async function audit(
  actorId: number | null,
  action: string,
  entity: string,
  entityId: number | null,
  data?: Prisma.InputJsonValue,
) {
  await prisma.auditLog.create({ data: { actorId, action, entity, entityId, data } })
}
