// Title and body of a phone notification, in the receiver's language.
// Reuses the in-app texts (i18n/locales → notifications.types.<type>); a text under
// notifications.push.<type> replaces it where the in-app one is too private for a lock screen.

export interface PushMessages {
  app: { name: string }
  kinds: Record<string, string>
  notifications: {
    types: Record<string, string>
    push: Record<string, string>
  }
}

export interface PushText {
  title: string
  body: string
}

/** Returns null when there is no text for this type (nothing should be sent). */
export function buildPushText(
  type: string,
  data: unknown,
  locale: string,
  messages: { ar: PushMessages, en: PushMessages },
): PushText | null {
  const m = locale === 'en' ? messages.en : messages.ar
  const template = m.notifications.push[type] ?? m.notifications.types[type]
  if (!template) return null

  const values = (data ?? {}) as Record<string, unknown>
  const body = template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = values[key]
    if (typeof value !== 'string') return ''
    return key === 'kind' ? (m.kinds[value] ?? '') : value
  })
  return { title: m.app.name, body }
}
