export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id < 1) fail(400, 'validation_error')
  const document = await prisma.employeeDocument.findUnique({ where: { id } })
  if (!document || document.userId !== actor.id) fail(404, 'not_found')
  if (!document.requiresSignature) fail(409, 'not_signable')
  if (document.signedAt) return { id, signedAt: document.signedAt.toISOString() }
  const signedAt = new Date()
  await prisma.employeeDocument.update({ where: { id }, data: { signedAt, signedById: actor.id } })
  await audit(actor.id, 'document_signed', 'document', id, {})
  return { id, signedAt: signedAt.toISOString() }
})
