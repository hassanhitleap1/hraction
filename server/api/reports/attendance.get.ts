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
      name: true,
      photoUrl: true,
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

  const employeeReports = employees.map((employee) => {
    const daysOff = parseWeekendDays(employee.weekendDays) ?? settings.weekendDays
    const days = Array.from({ length: daysInMonth }, (_, index) => {
      const dayDate = new Date(Date.UTC(year!, monthNumber! - 1, index + 1))
      const date = dayDate.toISOString().slice(0, 10)
      const eligible = !daysOff.includes(dayDate.getUTCDay())
        && (!employee.hireDate || employee.hireDate.getTime() <= dayDate.getTime())
      if (!eligible) return { day: index + 1, date, expected: 0, present: 0, absent: 0, excused: 0 }

      const attended = employee.attendance.some(record => record.date.getTime() === dayDate.getTime())
      if (attended) return { day: index + 1, date, expected: 1, present: 1, absent: 0, excused: 0 }
      const onApprovedVacation = employee.requests.some((request) =>
        request.startDate !== null && request.endDate !== null
        && request.startDate.getTime() <= dayDate.getTime()
        && request.endDate.getTime() >= dayDate.getTime(),
      )
      return onApprovedVacation
        ? { day: index + 1, date, expected: 1, present: 0, absent: 0, excused: 1 }
        : { day: index + 1, date, expected: 1, present: 0, absent: 1, excused: 0 }
    })

    const totals = days.reduce((total, day) => ({
      expected: total.expected + day.expected,
      present: total.present + day.present,
      absent: total.absent + day.absent,
      excused: total.excused + day.excused,
    }), { expected: 0, present: 0, absent: 0, excused: 0 })

    return {
      id: employee.id,
      name: employee.name,
      photoUrl: employee.photoUrl,
      totals,
      days,
    }
  })

  const days = Array.from({ length: daysInMonth }, (_, index) => {
    const date = new Date(Date.UTC(year!, monthNumber! - 1, index + 1)).toISOString().slice(0, 10)
    return employeeReports.reduce((total, employee) => {
      const day = employee.days[index]!
      return {
        day: index + 1,
        date,
        expected: total.expected + day.expected,
        present: total.present + day.present,
        absent: total.absent + day.absent,
        excused: total.excused + day.excused,
      }
    }, { day: index + 1, date, expected: 0, present: 0, absent: 0, excused: 0 })
  })

  return {
    month,
    employees: employeeReports,
    totals: days.reduce((total, day) => ({
      expected: total.expected + day.expected,
      present: total.present + day.present,
      absent: total.absent + day.absent,
      excused: total.excused + day.excused,
    }), { expected: 0, present: 0, absent: 0, excused: 0 }),
    days,
  }
})
