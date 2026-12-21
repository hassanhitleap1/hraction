import { z } from 'zod'

const schema = z.object({
  host: z.string().trim().min(1).max(255),
  port: z.number().int().min(1).max(65535),
  username: z.string().trim().min(1).max(255),
  password: z.string().min(1).max(1000),
  secure: z.boolean().default(true),
})

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const input = await parseBody(event, schema)
  await prisma.user.update({ where: { id: user.id }, data: {
    smtpHost: input.host, smtpPort: input.port, smtpUsername: input.username,
    smtpPassword: input.password, smtpSecure: input.secure,
  } })
  return { ok: true }
})
