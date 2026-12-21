import nodemailer from 'nodemailer'
import { prisma } from './prisma'
import type { RequestKind, User } from '@prisma/client'
import { directorsOf } from '#shared/business/access'
import { toOrgPerson } from './auth'

type MailRequest = {
  id: number
  kind: RequestKind
  subtype: string | null
  date: Date | null
  fromTime: string | null
  toTime: string | null
  startDate: Date | null
  endDate: Date | null
  days: number | null
  installments: number | null
  amount: unknown
  reason: string | null
  user: User
}

const address = (users: { email: string | null }[]) => users.map(u => u.email?.trim()).filter((email): email is string => Boolean(email))
const date = (d: Date | null) => d?.toISOString().slice(0, 10) ?? '—'

export async function sendApprovedRequestEmail(request: MailRequest) {
  const sender = request.user
  if (!sender.smtpHost || !sender.smtpPort || !sender.smtpUsername || !sender.smtpPassword) {
    console.warn(`[request-email] Request ${request.id}: sender SMTP is not configured`)
    return
  }

  let to: string[] = []
  let cc: string[] = []
  const hrUsers = await prisma.user.findMany({ where: { role: 'HR', isActive: true }, select: { email: true } })

  if (request.kind === 'ADVANCE') {
    to = address(hrUsers)
    const [accounting, ceos] = await Promise.all([
      prisma.user.findMany({ where: { department: { code: 'accounting' }, isActive: true }, select: { email: true } }),
      prisma.user.findMany({ where: { role: 'CEO', isActive: true }, select: { email: true } }),
    ])
    cc = [...address(accounting), ...address(ceos)]
  }
  else if (sender.role === 'DIRECTOR') {
    const ceos = await prisma.user.findMany({ where: { role: 'CEO', isActive: true }, select: { email: true } })
    to = address(ceos)
    cc = address(hrUsers)
  }
  else {
    const candidates = sender.departmentId === null ? [] : await prisma.user.findMany({
      where: { role: 'DIRECTOR', departmentId: sender.departmentId, isActive: true },
    })
    to = address(directorsOf(toOrgPerson(sender), candidates))
    cc = address(hrUsers)
  }

  to = [...new Set(to)]
  cc = [...new Set(cc.filter(e => !to.includes(e)))]
  if (!to.length) {
    console.warn(`[request-email] Request ${request.id}: no recipient email address configured`)
    return
  }

  const kindName = request.kind === 'VACATION' ? 'إجازة' : request.kind === 'HOURLY_LEAVE' ? 'مغادرة' : 'سلفة'
  const details = request.kind === 'VACATION'
    ? `النوع: ${request.subtype ?? '—'}\nمن: ${date(request.startDate)}\nإلى: ${date(request.endDate)}\nالأيام: ${request.days ?? '—'}`
    : request.kind === 'HOURLY_LEAVE'
      ? `النوع: ${request.subtype ?? '—'}\nالتاريخ: ${date(request.date)}\nالوقت: ${request.fromTime ?? '—'} - ${request.toTime ?? '—'}`
      : `المبلغ: ${Number(request.amount ?? 0)}\nعدد الأقساط: ${request.installments ?? '—'}`

  const transport = nodemailer.createTransport({
    host: sender.smtpHost,
    port: sender.smtpPort,
    secure: sender.smtpSecure,
    auth: { user: sender.smtpUsername, pass: sender.smtpPassword },
  })
  await transport.sendMail({
    from: { name: sender.name, address: sender.smtpUsername },
    replyTo: sender.email || undefined,
    to,
    cc,
    subject: `موافقة نهائية على طلب ${kindName} - ${sender.name}`,
    text: `تمت الموافقة النهائية على طلب ${kindName}.\n\nالموظف: ${sender.name}\nرقم الطلب: ${request.id}\n${details}${request.reason ? `\nالسبب: ${request.reason}` : ''}`,
  })
  await transport.close()
  await prisma.auditLog.create({
    data: {
      actorId: null,
      action: 'request_approval_email_sent',
      entity: 'request',
      entityId: request.id,
      data: { recipientCount: to.length + cc.length },
    },
  })
}
