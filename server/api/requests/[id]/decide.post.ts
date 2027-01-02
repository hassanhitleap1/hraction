// Approve / reject a request.
//  Leave: department director reviews and CEO makes the final decision; HR only gets updates.
//  Advances: HR approves first, then the CEO makes the final decision.
import { z } from 'zod'
import { decideRequest } from '#shared/business/access'
import { installmentPlan, monthKey } from '#shared/business/calc'
import { notifyRequestObservers } from '~~/server/utils/notify'
import { sendApprovedRequestEmail } from '~~/server/utils/requestEmail'

const schema = z.object({
  decision: z.enum(['approve', 'reject']),
  comment: z.string().trim().max(1000).optional().nullable(),
})

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = idParam(event)
  const { decision, comment } = await parseBody(event, schema)

  const request = await prisma.request.findUnique({ where: { id }, include: requestInclude })
  if (!request) fail(404, 'not_found')

  const me = toOrgPerson(actor)
  const result = decideRequest({ actor: me, requester: toOrgPerson(request.user), status: request.status, decision, kind: request.kind })
  if (!result.ok) fail(403, result.error)

  const now = new Date()
  const decisionWord = decision === 'approve' ? 'approved' : 'rejected'
  const stageData = result.stage === 'director'
    ? { directorId: actor.id, directorDecision: decisionWord, directorComment: comment || null, directorDecidedAt: now }
    : { hrId: actor.id, hrDecision: decisionWord, hrComment: comment || null, hrDecidedAt: now }
  const decisionData = result.stage === 'ceo'
    ? { ceoId: actor.id, ceoDecision: decisionWord, ceoComment: comment || null, ceoDecidedAt: now }
    : stageData

  await prisma.$transaction(async (tx) => {
    // Guard against two people deciding at the same moment
    const { count } = await tx.request.updateMany({
      where: { id, status: request.status },
      data: { ...decisionData, status: result.status },
    })
    if (count !== 1) fail(409, 'already_decided')

    // Approved advance → monthly installments starting with the salary of the month it was approved in
    if (request.kind === 'ADVANCE' && result.status === 'APPROVED' && request.amount) {
      const plan = installmentPlan(Number(request.amount), request.installments ?? 1, monthKey(now))
      await tx.advanceInstallment.createMany({
        data: plan.map(p => ({ requestId: id, userId: request.userId, month: p.month, amount: p.amount })),
      })
    }
  })

  // Notifications
  const payload = { requestId: id, kind: request.kind, by: actor.name, name: request.user.name, comment: comment || null }
  const link = `/request/${id}`
  if (result.status === 'PENDING_CEO') {
    const ceos = await prisma.user.findMany({ where: { role: 'CEO', isActive: true }, select: { id: true } })
    await notify(ceos.map(u => u.id), 'request_awaiting_ceo', payload, link)
    if (request.kind === 'ADVANCE') {
      await notify([request.userId], 'request_hr_approved', payload, link)
    }
    else {
      await notify([request.userId], 'request_director_approved', payload, link)
      if (result.stage === 'director') {
        await notifyRequestObservers([request.userId, actor.id], 'request_observer_waiting_ceo', payload, link, ['HR'])
      }
    }
  }
  else if (result.status === 'PENDING_HR') {
    if (result.stage !== 'ceo') await notify([request.userId], 'request_director_approved', payload, link)
    await notify(await hrUserIds(request.userId), 'request_awaiting_hr', payload, link)
  }
  else if (result.status === 'APPROVED') {
    await notify([request.userId], 'request_approved', payload, link)
    if (request.kind !== 'ADVANCE') await notifyRequestObservers([request.userId, actor.id], 'request_observer_approved', payload, link)
  }
  else if (result.status === 'REJECTED') {
    await notify([request.userId], 'request_rejected', payload, link)
    if (request.kind !== 'ADVANCE') await notifyRequestObservers([request.userId, actor.id], 'request_observer_rejected', payload, link)
  }

  await reopenForRequest(request) // a request of a closed year changes its carried-over days
  await audit(actor.id, `request_${decisionWord}`, 'request', id, { stage: result.stage, status: result.status, comment: comment || null })

  const updated = await prisma.request.findUniqueOrThrow({ where: { id }, include: requestInclude })
  if (result.status === 'APPROVED') {
    void sendApprovedRequestEmail(updated).catch((error) => {
      console.error(`[request-email] Could not send approval email for request ${id}:`, error)
    })
  }
  return serializeRequest(updated, me)
})
