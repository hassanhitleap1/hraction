import { z } from 'zod'
import { parseWeekendDays } from '#shared/business/calc'
import { COMPANY_TIME_ZONE } from '#shared/business/attendance'

const schema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) })

const companyTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: COMPANY_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function minutesAtCompanyTime(date: Date) {
  const parts = companyTime.formatToParts(date)
  const hour = Number(parts.find(part => part.type === 'hour')?.value ?? 0)
  const minute = Number(parts.find(part => part.type === 'minute')?.value ?? 0)
  return hour * 60 + minute
}

export default defineEventHandler(async (event) => {
  await requireManager(event)
  const { month } = parseQuery(event, schema)
  const start = dateValue(`${month}-01`)
  const [year, monthNumber] = month.split('-').map(Number)
  const end = new Date(Date.UTC(year!, monthNumber!, 1))
  const settings = await getSettings()

  const employees = await prisma.user.findMany({
    where: {
      OR: [
        { workStartTime: { not: null } },
        { attendance: { some: { date: { gte: start, lt: end } } } },
      ],
    },
    select: {
      id: true,
      name: true,
      photoUrl: true,
      workStartTime: true,
      weekendDays: true,
      attendance: {
        where: { date: { gte: start, lt: end } },
        orderBy: [{ date: 'asc' }, { checkInAt: 'asc' }],
        select: { date: true, checkInAt: true },
      },
    },
    orderBy: { name: 'asc' },
  })

  const rows = employees.map((employee) => {
    const daysOff = parseWeekendDays(employee.weekendDays) ?? settings.weekendDays
    const scheduledMinutes = employee.workStartTime
      ? Number(employee.workStartTime.slice(0, 2)) * 60 + Number(employee.workStartTime.slice(3, 5))
      : null
    const firstCheckInByDay = new Map<string, (typeof employee.attendance)[number]>()
    for (const record of employee.attendance) {
      const day = record.date.toISOString().slice(0, 10)
      if (!firstCheckInByDay.has(day)) firstCheckInByDay.set(day, record)
    }
    const lateEntries = scheduledMinutes === null
      ? []
      : [...firstCheckInByDay.values()].flatMap((record) => {
          if (daysOff.includes(record.date.getUTCDay())) return []
          const checkedInMinutes = minutesAtCompanyTime(record.checkInAt)
          return checkedInMinutes > scheduledMinutes
            ? [{ date: record.date.toISOString().slice(0, 10), checkInAt: record.checkInAt.toISOString(), minutesLate: checkedInMinutes - scheduledMinutes }]
            : []
        })

    return {
      user: { id: employee.id, name: employee.name, photoUrl: employee.photoUrl },
      workStartTime: employee.workStartTime,
      lateCount: lateEntries.length,
      totalMinutesLate: lateEntries.reduce((total, entry) => total + entry.minutesLate, 0),
      lateEntries,
    }
  })

  return {
    month,
    employees: rows.filter(row => row.workStartTime !== null),
    missingSchedule: rows.filter(row => row.workStartTime === null).map(row => row.user),
  }
})
