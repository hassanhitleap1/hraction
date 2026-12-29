import { z } from 'zod'
import { parseWeekendDays } from '#shared/business/calc'

const schema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) })

export default defineEventHandler(async (event) => {
  await requireManager(event)
  const { month } = parseQuery(event, schema)
  const [year, monthNumber] = month.split('-').map(Number)
  const start = dateValue(month + '-01')
  const end = new Date(Date.UTC(year!, monthNumber!, 1))
  const daysInMonth = new Date(Date.UTC(year!, monthNumber!, 0)).getUTCDate()
  const settings = await getSettings()

  const employees = await prisma.user.findMany({
    where: { isActive: true },
    select: {
      id: true,
      hireDate: true,
      weekendDays: true,
      attendance: {
        where: { date: { gte: start, lt: end } },
        select: { date: true },
      },
      requests: {
        where: {
          kind: 'VACATION',
          status: 'APPROVED',
          startDate: { lte: new Date(Date.UTC(year!, monthNumber!, 0)) },
          endDate: { gte: start },
        },
        select: { startDate: true, endDate: true },
      },
    },
  })

  const days = Array.from({ length: daysInMonth }, (_, index) => {
    const dayDate = new Date(Date.UTC(year!, monthNumber! - 1, index + 1))
    const date = dayDate.toISOString().slice(0, 10)
    let expected = 0
    let present = 0
    let absent = 0
    let excused = 0

    for (const employee of employees) {
      const daysOff = parseWeekendDays(employee.weekendDays) ?? settings.weekendDays
      if (daysOff.includes(dayDate.getUTCDay())) continue
      if (employee.hireDate && employee.hireDate.getTime() > dayDate.getTime()) continue
      expected++

      const attended = employee.attendance.some(record => record.date.getTime() === dayDate.getTime())
      if (attended) {
        present++
        continue
      }
      const onApprovedVacation = employee.requests.some((request) =>
        request.startDate !== null && request.endDate !== null
        && request.startDate.getTime() <= dayDate.getTime()
        && request.endDate.getTime() >= dayDate.getTime(),
      )
      if (onApprovedVacation) excused++
      else absent++
    }

    return { day: index + 1, date, expected, present, absent, excused }
  })

  return {
    month,
    totals: days.reduce((total, day) => ({
      expected: total.expected + day.expected,
      present: total.present + day.present,
      absent: total.absent + day.absent,
      excused: total.excused + day.excused,
    }), { expected: 0, present: 0, absent: 0, excused: 0 }),
    days,
  }
})
