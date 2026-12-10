// Push notifications through Firebase Cloud Messaging: Android app, iPhone app and web browsers.
// Off until FIREBASE_SERVICE_ACCOUNT_BASE64 is set — see .env.example.
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'
import { chunk, isDeadTokenError, oldestActiveTokenDate } from '#shared/business/push'
import { buildPushText } from '#shared/business/pushText'
import ar from '~~/i18n/locales/ar.json'
import en from '~~/i18n/locales/en.json'
import { prisma } from './prisma'

/** Android channel created by the app (app/plugins/native.client.ts) — it carries the custom sound. */
const PUSH_CHANNEL_ID = 'hr_alarm'

export interface PushResult {
  /** False when Firebase is not set up on this server (nothing was tried). */
  enabled: boolean
  /** Devices (phones / browsers) the users have registered. */
  devices: number
  sent: number
  failed: number
  /** Tokens Firebase no longer knows (app removed, browser permission revoked): deleted from the database. */
  removed: number
  errors: string[]
}

function firebaseMessaging() {
  const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64
  if (!encoded) return null
  const app = getApps()[0] ?? initializeApp({
    credential: cert(JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'))),
  })
  return getMessaging(app)
}

/** Full address of a page of the site, for a browser notification click (null when unknown). */
function absoluteLink(link: string | undefined): string | undefined {
  const base = process.env.HR_APP_URL?.trim().replace(/\/+$/, '')
  return link && base ? base + link : undefined
}

/**
 * Sends a notification to every registered device of these users, each in his own language.
 * One user: `sendPush([id], …)`. A group: pass all their ids — they are sent 500 at a time.
 */
export async function sendPush(userIds: number[], type: string, data: unknown, link?: string): Promise<PushResult> {
  const result: PushResult = { enabled: false, devices: 0, sent: 0, failed: 0, removed: 0, errors: [] }
  const messaging = firebaseMessaging()
  if (!messaging || !userIds.length) return result
  result.enabled = true

  const devices = await prisma.deviceToken.findMany({
    where: {
      userId: { in: userIds },
      updatedAt: { gte: oldestActiveTokenDate(new Date(), Number(useRuntimeConfig().session.maxAge)) },
      user: { isActive: true },
    },
    select: { token: true, user: { select: { locale: true } } },
  })
  result.devices = devices.length

  const dead: string[] = []
  const webLink = absoluteLink(link)
  for (const locale of new Set(devices.map(d => d.user.locale))) {
    const notification = buildPushText(type, data, locale, { ar, en })
    if (!notification) continue
    const tokens = devices.filter(d => d.user.locale === locale).map(d => d.token)
    for (const batch of chunk(tokens, 500)) {
      const response = await messaging.sendEachForMulticast({
        tokens: batch,
        notification,
        data: link ? { link } : {},
        // Custom sound: res/raw/notification.wav on Android (through the channel), the app bundle on iPhone
        android: { priority: 'high', notification: { channelId: PUSH_CHANNEL_ID, sound: 'notification' } },
        apns: { payload: { aps: { sound: 'notification.wav' } } },
        // Browsers: a click opens the page the notification is about
        webpush: {
          headers: { Urgency: 'high' },
          // Browsers can't play a custom sound for a closed site: the notification stays on screen until
          // clicked and vibrates hard (phones) instead
          notification: {
            icon: '/icon-192.png',
            badge: '/icon-192.png',
            dir: locale === 'en' ? 'ltr' : 'rtl',
            lang: locale,
            requireInteraction: true,
            vibrate: [600, 150, 600, 150, 600, 150, 1200],
          },
          ...(webLink ? { fcmOptions: { link: webLink } } : {}),
        },
      })
      result.sent += response.successCount
      result.failed += response.failureCount
      response.responses.forEach((r, i) => {
        if (!r.error) return
        if (isDeadTokenError(r.error.code)) dead.push(batch[i]!)
        else if (!result.errors.includes(r.error.code)) result.errors.push(r.error.code)
      })
    }
  }
  if (dead.length) {
    result.removed = (await prisma.deviceToken.deleteMany({ where: { token: { in: dead } } })).count
  }
  if (result.errors.length) console.error('Push notification errors:', result.errors.join(', '))
  return result
}
