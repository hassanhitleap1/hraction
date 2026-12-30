import { z } from 'zod'

const schema = z.object({ userId: z.number().int().positive(), reason: z.string().trim().min(1).max(100), lastWorkingDay: z.string().date(), settlementAmount: z.number().min(0).nullable().optional(), settlementNote: z.string().trim().max(5000).nullable().optional() })

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const input = await parseBody(event, schema)
  const user = await prisma.user.findUnique({ where: { id: input.userId } })
  if (!user) fail(404, 'not_found')
  const existing = await prisma.offboardingCase.findFirst({ where: { userId: input.userId, status: 'OPEN' } })
  if (existing) fail(409, 'offboarding_already_open')
  const titles = ['إعادة العهد', 'تسوية المستحقات', 'إيقاف الحسابات والصلاحيات', 'تسليم المهام والملفات']
  const record = await prisma.offboardingCase.create({
    data: {
      userId: input.userId,
      reason: input.reason,
      lastWorkingDay: new Date(`${input.lastWorkingDay}T00:00:00.000Z`),
      settlementAmount: input.settlementAmount ?? null,
      settlementNote: input.settlementNote || null,
      checklist: { create: titles.map((title, sortOrder) => ({ title, sortOrder })) },
    },
    include: { user: { select: { id: true, name: true, position: true, isActive: true } }, checklist: { orderBy: { sortOrder: 'asc' } } },
  })
  await audit(actor.id, 'offboarding_opened', 'offboarding', record.id, { userId: user.id, lastWorkingDay: input.lastWorkingDay })
  return record
})
