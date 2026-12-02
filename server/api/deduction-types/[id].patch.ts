// HR / IT rename a kind of monthly deduction or change its default amount (employees who already have it keep theirs).
export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  const body = await parseBody(event, deductionTypeSchema)
  if (!(await prisma.deductionType.findUnique({ where: { id } }))) fail(404, 'not_found')
  await prisma.deductionType.update({ where: { id }, data: body })
  await audit(actor.id, 'deduction_type_updated', 'deduction_type', id, body)
  return { ok: true }
})
