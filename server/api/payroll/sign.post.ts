import { z } from 'zod'

const schema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) })

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const { month } = await parseBody(event, schema)
  const record = await prisma.salaryRecord.findUnique({ where: { userId_month: { userId: actor.id, month } } })
  if (!record) fail(404, 'not_found')
  if (record.signedAt) return { month, signedAt: record.signedAt.toISOString() }
  const signedAt = new Date()
  await prisma.salaryRecord.update({ where: { id: record.id }, data: { signedAt, signedById: actor.id } })
  await audit(actor.id, 'salary_signed', 'salary', record.id, { month })
  return { month, signedAt: signedAt.toISOString() }
})
