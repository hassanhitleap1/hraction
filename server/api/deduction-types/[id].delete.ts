// HR / IT delete a kind of monthly deduction that no employee has (now or in the past).
export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  if (!(await prisma.deductionType.findUnique({ where: { id } }))) fail(404, 'not_found')
  if (await prisma.recurringDeduction.count({ where: { typeId: id } })) fail(409, 'deduction_type_in_use')
  await prisma.deductionType.delete({ where: { id } })
  await audit(actor.id, 'deduction_type_deleted', 'deduction_type', id)
  return { ok: true }
})
