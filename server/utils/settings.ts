import { prisma } from './prisma'
import { DEFAULT_SETTINGS, type HrSettings } from '#shared/business/types'

const toInt = (v: string | undefined, fallback: number) => {
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

const SETTINGS_CACHE_MS = 5_000
let settingsCache: { value: HrSettings, expiresAt: number } | null = null
let settingsLoad: Promise<HrSettings> | null = null
let settingsRevision = 0

const cloneSettings = (settings: HrSettings): HrSettings => ({
  ...settings,
  weekendDays: [...settings.weekendDays],
})

/** Reads the HR settings (falls back to the defaults for anything missing). */
export async function getSettings(): Promise<HrSettings> {
  if (settingsCache && settingsCache.expiresAt > Date.now()) return cloneSettings(settingsCache.value)
  if (!settingsLoad) {
    const revision = settingsRevision
    const load = (async () => {
      const rows = await prisma.setting.findMany()
      const map = Object.fromEntries(rows.map(r => [r.key, r.value]))
      const value: HrSettings = {
        sickLeaveDays: toInt(map.sickLeaveDays, DEFAULT_SETTINGS.sickLeaveDays),
        hourlyLeaveHoursPerMonth: toInt(map.hourlyLeaveHoursPerMonth, DEFAULT_SETTINGS.hourlyLeaveHoursPerMonth),
        weekendDays: map.weekendDays !== undefined
          ? map.weekendDays.split(',').filter(Boolean).map(Number).filter(d => d >= 0 && d <= 6)
          : DEFAULT_SETTINGS.weekendDays,
        maxAdvanceInstallments: Math.max(1, toInt(map.maxAdvanceInstallments, DEFAULT_SETTINGS.maxAdvanceInstallments)),
      }
      if (revision === settingsRevision) settingsCache = { value, expiresAt: Date.now() + SETTINGS_CACHE_MS }
      return revision === settingsRevision ? value : settingsCache?.value ?? value
    })()
    settingsLoad = load
  }
  const load = settingsLoad
  try {
    return cloneSettings(await load)
  }
  finally {
    if (settingsLoad === load) settingsLoad = null
  }
}

export async function saveSettings(settings: HrSettings) {
  const entries: Record<string, string> = {
    sickLeaveDays: String(settings.sickLeaveDays),
    hourlyLeaveHoursPerMonth: String(settings.hourlyLeaveHoursPerMonth),
    weekendDays: settings.weekendDays.join(','),
    maxAdvanceInstallments: String(settings.maxAdvanceInstallments),
  }
  await prisma.$transaction(
    Object.entries(entries).map(([key, value]) =>
      prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } }),
    ),
  )
  settingsRevision++
  settingsLoad = null
  settingsCache = { value: cloneSettings(settings), expiresAt: Date.now() + SETTINGS_CACHE_MS }
}
