import { z } from 'zod'

const schema = z.object({
  year: z.number().int().min(2000).max(new Date().getUTCFullYear()),
  hours: z.number().min(0).max(10000).refine(n => Math.round(n * 100) === n * 100),
  note: z.string().trim().min(2).max(255),
})

export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const input = await parseBody(event, schema)
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true } })
  if (!user) fail(404, 'not_found')
  const entry = await prisma.departureLedger.upsert({
    where: { userId_year: { userId: id, year: input.year } },
    create: { userId: id, ...input, createdById: actor.id },
    update: { hours: input.hours, note: input.note, createdById: actor.id },
  })
  await audit(actor.id, 'departure_ledger_saved', 'user', id, { year: input.year, hours: input.hours })
  return { ...entry, hours: Number(entry.hours) }
})
