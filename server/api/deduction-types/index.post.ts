// HR / IT add a kind of monthly deduction.
export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const body = await parseBody(event, deductionTypeSchema)
  const last = await prisma.deductionType.aggregate({ _max: { sortOrder: true } })
  const type = await prisma.deductionType.create({ data: { ...body, sortOrder: (last._max.sortOrder ?? 0) + 1 } })
  await audit(actor.id, 'deduction_type_created', 'deduction_type', type.id, body)
  return { id: type.id }
})
