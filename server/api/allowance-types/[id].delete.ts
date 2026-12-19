export default defineEventHandler(async (event) => {
  const actor = await requireManager(event)
  const id = idParam(event)
  if (!(await prisma.allowanceType.findUnique({ where: { id } }))) fail(404, 'not_found')
  if (await prisma.employeeAllowance.count({ where: { typeId: id } })) fail(409, 'allowance_type_in_use')
  await prisma.allowanceType.delete({ where: { id } })
  await audit(actor.id, 'allowance_type_deleted', 'allowance_type', id)
  return { ok: true }
})
