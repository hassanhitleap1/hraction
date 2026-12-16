import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { canViewPerson } from '#shared/business/access'
import { isValidMonth, monthKey, parseDateOnly } from '#shared/business/calc'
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

const vacationRequestSchema = z.object({
  kind: z.literal('VACATION'),
  subtype: z.enum(['annual', 'sick']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().max(1000).nullable().optional(),
})

const responseSchema = z.object({
  reply: z.string().min(1).max(1500),
  // Providers sometimes emit an incomplete action object even for a normal reply.
  // Validate it separately so malformed actions don't take down the conversation.
  request: z.unknown().optional().nullable(),
})

const toolSchemas = {
  search_requests: z.object({
    scope: z.enum(['mine', 'team']).default('mine'),
    kind: z.enum(['HOURLY_LEAVE', 'VACATION', 'ADVANCE']).optional(),
    status: z.enum(['PENDING', 'PENDING_DIRECTOR', 'PENDING_HR', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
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
          status: { type: 'string', enum: ['PENDING', 'PENDING_DIRECTOR', 'PENDING_HR', 'APPROVED', 'REJECTED', 'CANCELLED'] },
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

  if (name === 'search_requests') {
    const args = toolSchemas.search_requests.safeParse(input)
    if (!args.success) return { error: 'Tool arguments were invalid.', issues: args.error.issues.map(i => `${i.path.join('.')}: ${i.message}`) }
    const a = args.data
    const scope = actor.role === 'EMPLOYEE' ? 'mine' : a.scope
    const where: Prisma.RequestWhereInput = {}
    if (a.kind) where.kind = a.kind
    if (a.status === 'PENDING') where.status = { in: ['PENDING_DIRECTOR', 'PENDING_HR'] }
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
  const system = `You are the HR Action assistant. Reply in ${language}. Today in Asia/Amman is ${today}. Answer questions using the read-only database tools when they require employee, request, leave-balance, or salary facts; never guess database facts. For salary questions, call get_salary and clearly state the month and currency/amount fields returned; do not invent a currency if the database does not specify one. The tools enforce the logged-in user's permissions: employees see their own records, directors see their department and assigned branch, and HR/IT/CEO may see all. Never ask for or expose passwords, password hashes, API keys, or unrestricted database data. Help create annual or sick vacation requests only: ask follow-up questions when type/dates are unclear, and put a request in the final JSON only when all fields are certain. A single requested date means a one-day vacation. Do not claim a request was submitted or approved; the user must confirm it in the app. Return the final answer as JSON with a required reply string and optional request object containing kind VACATION, subtype annual or sick, ISO startDate and endDate, and optional reason.`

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
  try {
    const jsonText = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
    parsed = JSON.parse(jsonText)
  }
  catch (error) {
    const detail = error instanceof Error ? error.message : 'Invalid JSON'
    fail(502, 'assistant_invalid_response', { details: `Provider returned invalid JSON: ${detail.slice(0, 180)}` })
  }
  const response = responseSchema.safeParse(parsed)
  if (!response.success) {
    const details = response.error.issues
      .map(issue => `${issue.path.join('.') || 'response'}: ${issue.message}`)
      .join('; ')
      .slice(0, 300)
    fail(502, 'assistant_invalid_response', { details: `Provider response fields were invalid: ${details}` })
  }
  const vacationRequest = vacationRequestSchema.safeParse(response.data.request)
  return {
    reply: response.data.reply,
    ...(vacationRequest.success ? { request: vacationRequest.data } : {}),
  }
})
