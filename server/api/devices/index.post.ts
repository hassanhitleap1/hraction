// The Android / iOS app and the web site register this device for push notifications (repeated every time it is opened).
import { z } from 'zod'

const schema = z.object({
  token: z.string().min(1).max(512),
  platform: z.enum(['android', 'ios', 'web']),
})

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { token, platform } = await parseBody(event, schema)

  // "Log in as": HR / IT must not receive the employee's notifications on their own phone
  if ((await getUserSession(event)).impersonator) return { registered: false }

  // A phone belongs to whoever logged in on it last
  await prisma.deviceToken.upsert({
    where: { token },
    create: { token, platform, userId: user.id },
    update: { platform, userId: user.id, updatedAt: new Date() },
  })
  return { registered: true }
})
