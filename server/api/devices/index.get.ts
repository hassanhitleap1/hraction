// The devices (phones / browsers) that receive my push notifications, and whether the server can send them.
import { oldestActiveTokenDate } from '#shared/business/push'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const devices = await prisma.deviceToken.findMany({
    where: {
      userId: user.id,
      updatedAt: { gte: oldestActiveTokenDate(new Date(), Number(useRuntimeConfig().session.maxAge)) },
    },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, platform: true, createdAt: true, updatedAt: true },
  })
  return { pushEnabled: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64), devices }
})
