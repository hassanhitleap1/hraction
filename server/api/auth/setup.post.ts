// First login: new password + department (+ branch for Retail) + language. Shown only once.
import { z } from 'zod'
import { hashPassword, isStrongPassword } from '#shared/business/password'

const schema = z.object({
  newPassword: z.string().min(1).max(100),
  confirmPassword: z.string(),
  locale: z.enum(['ar', 'en']),
})

export default defineEventHandler(async (event) => {
  await forbidWhileImpersonating(event)
  const user = await requireUser(event, { allowSetup: true })
  if (!user.mustChangePassword) fail(400, 'setup_already_done')

  const body = await parseBody(event, schema)
  if (body.newPassword !== body.confirmPassword) fail(400, 'passwords_do_not_match')
  if (!isStrongPassword(body.newPassword)) fail(400, 'weak_password')

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(body.newPassword),
      mustChangePassword: false,
      locale: body.locale,
    },
  })

  await audit(user.id, 'setup_completed', 'user', user.id)
  await writeSession(event, updated)
  return { ok: true }
})
