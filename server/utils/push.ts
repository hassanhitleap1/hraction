// Phone notifications (Firebase Cloud Messaging, for both Android and iPhone).
// Off until FIREBASE_SERVICE_ACCOUNT_BASE64 is set — see docs/mobile.md.
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'
import { chunk, isDeadTokenError, oldestActiveTokenDate } from '#shared/business/push'
import { buildPushText } from '#shared/business/pushText'
import ar from '~~/i18n/locales/ar.json'
import en from '~~/i18n/locales/en.json'
import { prisma } from './prisma'

function firebaseMessaging() {
  const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64
  if (!encoded) return null
  const app = getApps()[0] ?? initializeApp({
    credential: cert(JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'))),
  })
  return getMessaging(app)
}

/** Sends a notification to the phones of these users, each in his own language. */
export async function sendPush(userIds: number[], type: string, data: unknown, link?: string) {
  const messaging = firebaseMessaging()
  if (!messaging) return

  const devices = await prisma.deviceToken.findMany({
    where: {
      userId: { in: userIds },
      updatedAt: { gte: oldestActiveTokenDate(new Date(), Number(useRuntimeConfig().session.maxAge)) },
      user: { isActive: true },
    },
    select: { token: true, user: { select: { locale: true } } },
  })

  const dead: string[] = []
  for (const locale of new Set(devices.map(d => d.user.locale))) {
    const notification = buildPushText(type, data, locale, { ar, en })
    if (!notification) return
    const tokens = devices.filter(d => d.user.locale === locale).map(d => d.token)
    for (const batch of chunk(tokens, 500)) {
      const result = await messaging.sendEachForMulticast({
        tokens: batch,
        notification,
        data: link ? { link } : {},
        android: { priority: 'high' },
        apns: { payload: { aps: { sound: 'default' } } },
      })
      result.responses.forEach((response, i) => {
        if (isDeadTokenError(response.error?.code)) dead.push(batch[i]!)
      })
    }
  }
  if (dead.length) await prisma.deviceToken.deleteMany({ where: { token: { in: dead } } })
}
