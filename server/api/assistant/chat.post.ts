import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { canManage, canRecordDeductionFor, canRecordDeductions, canViewPerson } from '#shared/business/access'
import { isValidMonth, isValidTime, monthKey, parseDateOnly } from '#shared/business/calc'
import { toOrgPerson, teamWhere } from '../../utils/auth'
import { requestInclude, serializeRequest } from '../../utils/serialize'
import { getSalary } from '../../utils/balances'

const schema = z.object({
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(2000),
  })).min(1).max(12),
  locale: z.enum(['ar', 'en']).default('ar'),
})

const assistantActionSchema = z.union([
  z.object({ type: z.literal('request'), kind: z.literal('VACATION'), subtype: z.enum(['annual', 'sick']), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => !!parseDateOnly(value)), endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => !!parseDateOnly(value)), reason: z.string().max(1000).nullable().optional() }),
  z.object({ type: z.literal('request'), kind: z.literal('HOURLY_LEAVE'), subtype: z.enum(['personal', 'work']), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => !!parseDateOnly(value)), fromTime: z.string().refine(isValidTime), toTime: z.string().refine(isValidTime), reason: z.string().max(1000).nullable().optional() }),
  z.object({ type: z.literal('request'), kind: z.literal('ADVANCE'), amount: z.number().positive().max(1_000_000), installments: z.number().int().min(1).max(120), reason: z.string().max(1000).nullable().optional() }),
  z.object({ type: z.literal('deduction'), userId: z.number().int().positive(), amount: z.number().positive().max(1_000_000), month: z.string().refine(isValidMonth), reason: z.string().trim().min(1).max(1000) }),
  z.object({ type: z.literal('announcement'), title: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(5000), departmentId: z.number().int().positive().nullable() }),
])

const responseSchema = z.object({
  reply: z.string().min(1).max(1500),
  // Actions are proposals only; users confirm before the client calls a write API.
  action: z.unknown().optional().nullable(),
})

const toolSchemas = {
  search_requests: z.object({
    scope: z.enum(['mine', 'team']).default('mine'),
    kind: z.enum(['HOURLY_LEAVE', 'VACATION', 'ADVANCE']).optional(),
    status: z.enum(['PENDING', 'PENDING_DIRECTOR', 'PENDING_HR', 'PENDING_CEO', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
    employeeName: z.string().trim().min(1).max(100).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    limit: z.number().int().min(1).max(25).default(10),
  }),
  list_team_members: z.object({
    search: z.string().trim().min(1).max(100).optional(),
    limit: z.number().int().min(1).max(30).default(20),
  }),
  get_leave_balance: z.object({
    employeeId: z.number().int().positive().optional(),
  }),
  get_salary: z.object({
    employeeId: z.number().int().positive().optional(),
    month: z.string().refine(isValidMonth).optional(),
  }),
  list_departments: z.object({}),
}

const assistantTools = [
  {
    type: 'function',
    function: {
      name: 'search_requests',
      description: 'Read recent HR requests. Employees are restricted to their own records. Managers can read only their authorized team; HR, IT, and CEO can read all records.',
      parameters: {
        type: 'object', additionalProperties: false,
        properties: {
          scope: { type: 'string', enum: ['mine', 'team'] },
          kind: { type: 'string', enum: ['HOURLY_LEAVE', 'VACATION', 'ADVANCE'] },
          status: { type: 'string', enum: ['PENDING', 'PENDING_DIRECTOR', 'PENDING_HR', 'PENDING_CEO', 'APPROVED', 'REJECTED', 'CANCELLED'] },
          employeeName: { type: 'string' },
          from: { type: 'string', description: 'Start date, YYYY-MM-DD' },
          to: { type: 'string', description: 'End date, YYYY-MM-DD' },
          limit: { type: 'integer', minimum: 1, maximum: 25 },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_team_members',
      description: 'Find employees visible to the current user. Employees can only find themselves. Returns names and organizational roles, never credentials.',
      parameters: {
        type: 'object', additionalProperties: false,
        properties: { search: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 30 } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_leave_balance',
      description: 'Read annual and sick leave balances for the current user or a visible employee. Find an employee first if their ID is not known.',
      parameters: {
        type: 'object', additionalProperties: false,
        properties: { employeeId: { type: 'integer', minimum: 1 } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_salary',
      description: 'Read the computed net salary and breakdown for the current user or a visible employee. Employees can only read their own salary; directors only their authorized department and branch; HR, IT, and CEO can read all. Default to the current month.',
      parameters: {
        type: 'object', additionalProperties: false,
        properties: {
          employeeId: { type: 'integer', minimum: 1 },
          month: { type: 'string', description: 'Optional month as YYYY-MM; defaults to the current month.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_departments',
      description: 'List department IDs and names. Only HR, IT, or CEO may use this when preparing an announcement.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
    },
  },
]

type AssistantToolCall = { id: string, type: 'function', function: { name: string, arguments: string } }
type ProviderMessage = { role: string, content?: string | { type?: string, text?: string }[] | null, tool_calls?: AssistantToolCall[] }
type ProviderPayload = {
  choices?: { finish_reason?: string | null, message?: ProviderMessage }[]
  error?: { message?: string, code?: string }
}

async function executeAssistantTool(name: string, rawArgs: string, actor: Awaited<ReturnType<typeof requireUser>>) {
  if (!Object.prototype.hasOwnProperty.call(toolSchemas, name)) return { error: 'Unknown read tool.' }
  let input: unknown
  try { input = JSON.parse(rawArgs) }
  catch { return { error: 'Tool arguments were not valid JSON.' } }

  const person = toOrgPerson(actor)

  if (name === 'list_departments') {
    if (!canManage(actor.role)) return { error: 'Only HR, IT, or CEO can list departments for announcements.' }
    return prisma.department.findMany({ select: { id: true, nameAr: true, nameEn: true }, orderBy: { nameEn: 'asc' } })
  }

  if (name === 'search_requests') {
    const args = toolSchemas.search_requests.safeParse(input)
    if (!args.success) return { error: 'Tool arguments were invalid.', issues: args.error.issues.map(i => `${i.path.join('.')}: ${i.message}`) }
    const a = args.data
    const scope = actor.role === 'EMPLOYEE' ? 'mine' : a.scope
    const where: Prisma.RequestWhereInput = {}
    if (a.kind) where.kind = a.kind
    if (a.status === 'PENDING') where.status = { in: ['PENDING_DIRECTOR', 'PENDING_HR', 'PENDING_CEO'] }
    else if (a.status) where.status = a.status
    if (scope === 'mine') where.userId = actor.id
    else {
      where.user = {
        AND: [
          teamWhere(person),
          ...(a.employeeName ? [{ name: { contains: a.employeeName } }] : []),
        ],
      }
    }
    const from = a.from ? parseDateOnly(a.from) : null
    const to = a.to ? parseDateOnly(a.to) : null
    if ((a.from && !from) || (a.to && !to)) return { error: 'Date is invalid.' }
    if (from || to) {
      const range = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) }
      const endOfTo = to ? new Date(to.getTime() + 86_399_999) : null
      where.OR = [
        { kind: 'HOURLY_LEAVE', date: range },
        { kind: 'VACATION', startDate: range },
        { kind: 'ADVANCE', createdAt: { ...(from ? { gte: from } : {}), ...(endOfTo ? { lte: endOfTo } : {}) } },
      ]
    }
    const rows = await prisma.request.findMany({
      where, include: requestInclude, orderBy: { createdAt: 'desc' }, take: a.limit,
    })
    return { scope, count: rows.length, hasMore: rows.length === a.limit, requests: rows.map(r => serializeRequest(r, person)) }
  }

  if (name === 'list_team_members') {
    const args = toolSchemas.list_team_members.safeParse(input)
    if (!args.success) return { error: 'Tool arguments were invalid.', issues: args.error.issues.map(i => `${i.path.join('.')}: ${i.message}`) }
    const a = args.data
    const users = await prisma.user.findMany({
      where: {
        AND: [
          actor.role === 'EMPLOYEE' ? { id: actor.id } : teamWhere(person),
          { isActive: true },
          ...(a.search ? [{ name: { contains: a.search } }] : []),
        ],
      },
      select: {
        id: true, name: true, position: true, role: true,
        department: { select: { nameAr: true, nameEn: true } },
        branch: { select: { nameAr: true, nameEn: true } },
      },
      orderBy: { name: 'asc' },
      take: a.limit,
    })
    return { count: users.length, hasMore: users.length === a.limit, employees: users }
  }

  if (name === 'get_leave_balance') {
    const args = toolSchemas.get_leave_balance.safeParse(input)
    if (!args.success) return { error: 'Tool arguments were invalid.', issues: args.error.issues.map(i => `${i.path.join('.')}: ${i.message}`) }
    const a = args.data
    const target = a.employeeId
      ? await prisma.user.findUnique({ where: { id: a.employeeId }, include: { department: true, branch: true } })
      : actor
    if (!target || !canViewPerson(person, toOrgPerson(target))) return { error: 'Employee is not visible to the current user.' }
    const settings = await getSettings()
    const balances = await getBalances(target, settings, new Date(), { persist: false })
    return {
      employee: { id: target.id, name: target.name },
      year: balances.year,
      annual: balances.annual,
      sick: balances.sick,
      hourly: balances.hourly,
    }
  }

  const args = toolSchemas.get_salary.safeParse(input)
  if (!args.success) return { error: 'Tool arguments were invalid.', issues: args.error.issues.map(i => `${i.path.join('.')}: ${i.message}`) }
  const a = args.data
  const target = a.employeeId
    ? await prisma.user.findUnique({ where: { id: a.employeeId }, include: { department: true, branch: true } })
    : actor
  if (!target || !canViewPerson(person, toOrgPerson(target))) return { error: 'Employee is not visible to the current user.' }
  const salary = await getSalary(target, a.month ?? monthKey(new Date()))
  return { employee: { id: target.id, name: target.name }, ...salary }
}

export default defineEventHandler(async (event) => {
  const actor = await requireUser(event)
  const body = await parseBody(event, schema)

  // Common factual voice commands should not pay for a model round trip.
  // These high-confidence patterns go directly to the same permission-checked
  // read tools used by the AI assistant.
  const question = body.messages.at(-1)?.content ?? ''
  const asksLeaveBalance = /رصيد|رصيدي|المتبقي من الإجاز|كم.*إجاز|how many.*(leave|vacation)|remaining.*(leave|vacation)|leave balance|vacation balance/i.test(question)
  if (asksLeaveBalance) {
    const result = await executeAssistantTool('get_leave_balance', '{}', actor) as {
      employee?: { name: string }, year?: number,
      annual?: { remaining: number }, sick?: { remaining: number }, hourly?: { remaining: number }, error?: string,
    }
    if (result.error || !result.annual || !result.sick || !result.hourly) fail(500, 'assistant_fast_command_failed')
    const n = (value: number) => new Intl.NumberFormat(body.locale === 'ar' ? 'ar-JO' : 'en-US', { maximumFractionDigits: 2 }).format(value)
    const reply = body.locale === 'ar'
      ? `رصيدك المتبقي لعام ${result.year}: ${n(result.annual.remaining)} يوم سنوي، ${n(result.sick.remaining)} يوم مرضي، و${n(result.hourly.remaining)} ساعة مغادرة.`
      : `Your remaining balance for ${result.year}: ${n(result.annual.remaining)} annual days, ${n(result.sick.remaining)} sick days, and ${n(result.hourly.remaining)} departure hours.`
    return { reply }
  }

  const asksSalary = /راتبي|صافي راتبي|كم.*راتب|\bmy salary\b|\bnet salary\b|\bsalary this month\b|\bpaycheck\b/i.test(question)
  if (asksSalary) {
    const result = await executeAssistantTool('get_salary', '{}', actor) as {
      month?: string, net?: number, baseSalary?: number, advances?: number, deductions?: number, recurring?: number, error?: string,
    }
    if (result.error || typeof result.net !== 'number' || !result.month) fail(500, 'assistant_fast_command_failed')
    const n = (value: number) => new Intl.NumberFormat(body.locale === 'ar' ? 'ar-JO' : 'en-US', { maximumFractionDigits: 2 }).format(value)
    const reply = body.locale === 'ar'
      ? `صافي راتبك لشهر ${result.month}: ${n(result.net)}. هذا المبلغ بعد خصم السلف والخصومات والاقتطاعات الشهرية.`
      : `Your net salary for ${result.month} is ${n(result.net)}, after advances and monthly and one-time deductions.`
    return { reply }
  }

  // Handle common annual/sick leave requests deterministically. This avoids
  // model drift between annual leave and hourly departure, and resolves dates
  // such as "today" using the organization's Amman timezone.
  const userMessages = body.messages.filter(message => message.role === 'user').map(message => message.content)
  const latestUserText = userMessages.at(-1) ?? ''
  const lower = (value: string) => value.toLocaleLowerCase()
  const hasLeaveIntent = (value: string) => /بدي|اريد|أريد|حاب|عايز|اطلب|أطلب|طلب|قدم|قدّم|تقديم|need|want|request|apply/i.test(value)
  const hasVacationWord = (value: string) => /إجاز|اجاز|vacation|annual leave|sick leave/i.test(value)
  const latestAssistantText = body.messages.filter(message => message.role === 'assistant').at(-1)?.content ?? ''
  const assistantAskedLeaveDetail = /تاريخ.{0,20}(?:إجاز|اجاز)|(?:إجاز|اجاز).{0,20}تاريخ|أي تاريخ|سنوية.{0,12}مرضية|annual.{0,18}sick|which date|what date/i.test(latestAssistantText)
  const freshVacationRequest = hasLeaveIntent(latestUserText) && hasVacationWord(latestUserText)
  const requestAnchor = userMessages.slice(0, -1).findLastIndex(text => hasLeaveIntent(text) && hasVacationWord(text))
  const isVacationFollowup = assistantAskedLeaveDetail && requestAnchor >= 0
  const vacationConversation = freshVacationRequest
    ? latestUserText
    : isVacationFollowup ? userMessages.slice(requestAnchor).join(' ') : ''
  const conversation = lower(vacationConversation)
  const hasHourlyWord = /مغادرة|مغادره|ساع(?:ة|ات)|استئذان|مشوار|hourly|departure/i.test(conversation)
  if (vacationConversation && !hasHourlyWord) {
    const normalized = conversation.replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
    const yearToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman', year: 'numeric' }).format(new Date())
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    const addDays = (date: string, days: number) => {
      const value = new Date(`${date}T12:00:00.000Z`)
      value.setUTCDate(value.getUTCDate() + days)
      return value.toISOString().slice(0, 10)
    }
    const dates: string[] = []
    if (/اليوم|هاليوم|today/i.test(normalized)) dates.push(today)
    if (/بعد\s*بكر|day after tomorrow/i.test(normalized)) dates.push(addDays(today, 2))
    else if (/بكرة|بكرا|غدا|غداً|tomorrow/i.test(normalized)) dates.push(addDays(today, 1))
    for (const match of normalized.matchAll(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g)) {
      const iso = `${match[1]}-${String(match[2]).padStart(2, '0')}-${String(match[3]).padStart(2, '0')}`
      if (parseDateOnly(iso)) dates.push(iso)
    }
    for (const match of normalized.matchAll(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/g)) {
      const day = Number(match[1]), month = Number(match[2]), year = Number(match[3] ?? yearToday)
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      if (parseDateOnly(iso)) dates.push(iso)
    }
    const uniqueDates = [...new Set(dates)]
    const subtype = /مرض|مرضيه|مرضية|sick/i.test(normalized) ? 'sick'
      : /سنوي|سنوية|سنويه|عادي|اعتيادي|annual|normal/i.test(normalized) ? 'annual'
        : null
    if (!subtype) {
      return { reply: body.locale === 'ar' ? 'أكيد. تقصد إجازة سنوية ولا مرضية؟' : 'Sure. Is this annual leave or sick leave?' }
    }
    if (!uniqueDates.length) {
      return { reply: body.locale === 'ar' ? 'تمام، إجازة سنوية. لأي تاريخ؟ اكتب التاريخ أو قل اليوم أو بكرة.' : 'Sure. What date should I use? You can give me a date or say today or tomorrow.' }
    }
    const startDate = uniqueDates[0]!
    const endDate = uniqueDates[1] ?? startDate
    const reply = body.locale === 'ar'
      ? `جهزت طلب الإجازة ${subtype === 'annual' ? 'السنوية' : 'المرضية'} من ${startDate} إلى ${endDate}. راجع التفاصيل واضغط تأكيد وإرسال.`
      : `I prepared your ${subtype} leave from ${startDate} to ${endDate}. Review the details and confirm to send it.`
    return { reply, action: { type: 'request', kind: 'VACATION', subtype, startDate, endDate } }
  }

  const config = useRuntimeConfig(event)
  const openRouterKey = config.openRouterApiKey || process.env.OPENROUTER_API_KEY
  const openAiKey = config.openAiApiKey || process.env.OPENAI_API_KEY
  const apiKey = openRouterKey || openAiKey
  if (!apiKey) fail(503, 'assistant_not_configured')
  const useOpenRouter = Boolean(openRouterKey) || apiKey.startsWith('sk-or-')
  const endpoint = useOpenRouter
    ? 'https://openrouter.ai/api/v1/chat/completions'
    : 'https://api.openai.com/v1/chat/completions'
  const model = useOpenRouter
    ? process.env.OPENROUTER_MODEL || config.openRouterModel || 'openai/gpt-4o-mini'
    : process.env.OPENAI_MODEL || config.openAiModel || 'gpt-4o-mini'

  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  const language = body.locale === 'ar' ? 'Arabic' : 'English'
  const currentMonth = monthKey(new Date())
  const system = `You are the HR Action assistant. Reply in ${language}. Today in Asia/Amman is ${today}; current month is ${currentMonth}. The logged-in user's role is ${actor.role}. This role may record deductions: ${canRecordDeductions(actor.role)}. This role may create announcements: ${canManage(actor.role)}. Use read-only database tools for HR facts and never guess database facts. Never expose passwords, API keys, or unrestricted records. Respect the logged-in user's role, department, and branch. Employees can request only for themselves; directors can record deductions only for employees they are authorized to manage; HR, IT, and CEO can create announcements and record deductions for authorized employees. The server rechecks every target and the write APIs enforce permissions.

Understand informal spoken Arabic, including Jordanian/Levantine dialect, omitted punctuation, speech-to-text mistakes, and short fragments. Infer the intended HR task from context and normalize wording into clear Arabic. Do not insist that the user say a formal command. Do not invent dates, amounts, employee identities, or other critical details; ask one short follow-up question when a required field is missing.

You may prepare one action proposal for a salary advance (ADVANCE: amount required; installments default 1), hourly departure (HOURLY_LEAVE: subtype personal/work, date, fromTime, toTime required), annual or sick vacation (VACATION: subtype and dates required; a single date means one day), deduction (employee, amount, reason required; month defaults to ${currentMonth}), or announcement (title and body required; departmentId null means everyone). Ask follow-up questions for any missing or ambiguous required field. For a deduction, use list_team_members to resolve the named employee and never invent an ID. For a department announcement, use list_departments and match the spoken department name to its actual record; account for common aliases and speech recognition spelling errors. For example, “بالتعليم كل واحد يلتزم دوامه” means prepare an announcement for the Education department about everyone following their working hours: use a concise title such as “الالتزام بالدوام” and a clear, faithful body such as “يرجى من جميع الموظفين الالتزام بمواعيد الدوام الرسمية.” Set that department's actual ID, not everyone, and do not add penalties, dates, or policies the user did not say. A clear instruction to tell employees something can imply an announcement even if the user does not say “أنشئ تعميم”; ask only if the department or intended message cannot be identified. Do not propose actions that this role cannot create. Never say an action was sent, approved, or published before confirmation. Return JSON with required reply and optional action object. An action object must include type request/deduction/announcement and all fields needed by that action; omit it until the proposal is complete.`

  const providerMessages: Record<string, unknown>[] = [
    { role: 'system', content: system },
    ...body.messages,
  ]
  let payload: ProviderPayload | null = null
  for (let round = 0; round < 4; round++) {
    let result: Response
    try {
      result = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          ...(useOpenRouter ? { 'HTTP-Referer': 'https://hr.actionmobileb2b.io', 'X-Title': 'HR Action' } : {}),
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          tools: assistantTools,
          tool_choice: round === 3 ? 'none' : 'auto',
          parallel_tool_calls: false,
          messages: providerMessages,
        }),
        signal: AbortSignal.timeout(20_000),
      })
    }
    catch (error) {
      const detail = error instanceof Error ? error.message.replace(apiKey, '[redacted]').slice(0, 240) : 'Network request failed'
      fail(502, 'assistant_connection_failed', { details: detail })
    }

    payload = await result.json().catch(() => null) as ProviderPayload | null
    if (!result.ok) {
      const details = (payload?.error?.message || `Provider returned HTTP ${result.status}`)
        .replace(apiKey, '[redacted]')
        .slice(0, 300)
      const code = result.status === 401 || result.status === 403 ? 'assistant_auth_failed'
        : result.status === 402 ? 'assistant_credits_required'
          : result.status === 404 ? 'assistant_model_unavailable'
            : result.status === 429 ? 'assistant_rate_limited'
              : result.status >= 500 ? 'assistant_provider_error'
                : 'assistant_provider_rejected'
      fail(502, code, { details })
    }

    const message = payload?.choices?.[0]?.message
    const calls = message?.tool_calls ?? []
    if (!calls.length) break
    providerMessages.push(message as unknown as Record<string, unknown>)
    for (const call of calls) {
      const toolResult = await executeAssistantTool(call.function.name, call.function.arguments, actor)
      providerMessages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(toolResult),
      })
    }
  }

  const content = payload?.choices?.[0]?.message?.content
  const raw = typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content.map(part => part.text || '').join('')
      : ''
  if (!raw) {
    fail(502, 'assistant_invalid_response', {
      details: `Provider returned no text (finish reason: ${payload?.choices?.[0]?.finish_reason || 'unknown'}).`,
    })
  }

  let parsed: unknown
  let isJsonResponse = true
  try {
    const jsonText = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
    parsed = JSON.parse(jsonText)
  } catch {
    // Some OpenAI-compatible providers ignore json_object and return plain text.
    // Keep that useful answer instead of surfacing a provider-format error.
    isJsonResponse = false
    parsed = null
  }

  const parsedObject = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : null
  const candidateReply = parsedObject
    ? [parsedObject.reply, parsedObject.message, parsedObject.text, parsedObject.content]
      .find(value => typeof value === 'string' && value.trim())
    : !isJsonResponse ? raw : null
  const reply = typeof candidateReply === 'string'
    ? candidateReply.trim().slice(0, 1500)
    : body.locale === 'ar'
      ? 'عذرًا، ما قدرت أجهّز رد واضح. ممكن تعيد صياغة طلبك؟'
      : 'Sorry, I could not prepare a clear reply. Could you rephrase your request?'
  const response = responseSchema.safeParse({
    reply,
    ...(parsedObject && 'action' in parsedObject ? { action: parsedObject.action } : {}),
  })
  if (!response.success) {
    const details = response.error.issues
      .map(issue => `${issue.path.join('.') || 'response'}: ${issue.message}`)
      .join('; ')
      .slice(0, 300)
    fail(502, 'assistant_invalid_response', { details: `Provider response fields were invalid: ${details}` })
  }
  const parsedAction = assistantActionSchema.safeParse(response.data.action)
  const action = parsedAction.success ? parsedAction.data : null

  if (action?.type === 'deduction') {
    if (!canRecordDeductions(actor.role)) {
      return { reply: body.locale === 'ar' ? 'حسب صلاحيتك الحالية، ما بتقدر تسجّل خصم.' : 'Your current role cannot record deductions.' }
    }
    const employee = await prisma.user.findUnique({ where: { id: action.userId } })
    if (!employee || !employee.isActive || !canRecordDeductionFor(toOrgPerson(actor), toOrgPerson(employee))) {
      return { reply: body.locale === 'ar' ? 'ما لقيت موظفًا ضمن نطاق صلاحيتك. أعطني اسم موظف مسموح لك بإدارته.' : 'I could not find an employee within your authorized scope. Please give me the name of an employee you can manage.' }
    }
    return { reply: response.data.reply, action: { ...action, employeeName: employee.name } }
  }

  if (action?.type === 'announcement') {
    if (!canManage(actor.role)) {
      return { reply: body.locale === 'ar' ? 'إنشاء التعميم متاح فقط لـ HR وIT وCEO.' : 'Only HR, IT, and CEO can create announcements.' }
    }
    if (action.departmentId !== null) {
      const department = await prisma.department.findUnique({ where: { id: action.departmentId }, select: { id: true, nameAr: true, nameEn: true } })
      if (!department) return { reply: body.locale === 'ar' ? 'ما قدرت أحدد القسم المطلوب. اذكر اسم القسم مرة ثانية.' : 'I could not identify that department. Please say its name again.' }
      return { reply: response.data.reply, action: { ...action, departmentName: body.locale === 'ar' ? department.nameAr : department.nameEn } }
    }
  }

  return {
    reply: response.data.reply,
    ...(action ? { action } : {}),
  }
})
