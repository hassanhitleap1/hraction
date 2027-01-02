/** How a notification looks: its translated text, icon and color (notifications page and pop-up). */
export interface NotificationView {
  id: number
  type: string
  data: unknown
  link: string | null
}

const ICONS: Record<string, { icon: string, color: string }> = {
  request_submitted: { icon: 'inbox', color: 'bg-sky-50 text-sky-600' },
  request_awaiting_hr: { icon: 'inbox', color: 'bg-sky-50 text-sky-600' },
  request_awaiting_ceo: { icon: 'inbox', color: 'bg-sky-50 text-sky-600' },
  request_hr_approved: { icon: 'check', color: 'bg-emerald-50 text-emerald-600' },
  request_director_approved: { icon: 'check', color: 'bg-emerald-50 text-emerald-600' },
  request_approved: { icon: 'check', color: 'bg-emerald-50 text-emerald-600' },
  request_observer_approved: { icon: 'inbox', color: 'bg-indigo-50 text-indigo-600' },
  request_observer_rejected: { icon: 'inbox', color: 'bg-slate-100 text-slate-600' },
  request_observer_waiting_ceo: { icon: 'inbox', color: 'bg-sky-50 text-sky-600' },
  request_rejected: { icon: 'x', color: 'bg-rose-50 text-rose-600' },
  deduction_pending: { icon: 'deduction', color: 'bg-amber-50 text-amber-600' },
  deduction_applied: { icon: 'deduction', color: 'bg-rose-50 text-rose-600' },
  deduction_rejected: { icon: 'x', color: 'bg-slate-100 text-slate-600' },
  registration_pending: { icon: 'inbox', color: 'bg-sky-50 text-sky-600' },
  announcement: { icon: 'megaphone', color: 'bg-violet-50 text-violet-600' },
  document_added: { icon: 'paperclip', color: 'bg-brand-50 text-brand-600' },
  task_assigned: { icon: 'check', color: 'bg-sky-50 text-sky-600' },
  custody_assigned: { icon: 'inbox', color: 'bg-sky-50 text-sky-600' },
  custody_accepted: { icon: 'check', color: 'bg-emerald-50 text-emerald-600' },
  custody_returned: { icon: 'check', color: 'bg-slate-100 text-slate-600' },
}

export function useNotificationDisplay() {
  const { t, locale } = useI18n()

  const text = (n: NotificationView) => {
    const d = (n.data ?? {}) as Record<string, unknown>
    const kind = typeof d.kind === 'string' ? t(`kinds.${d.kind}`) : ''
    const amount = typeof d.amount === 'number' ? formatMoney(d.amount, locale.value) : ''
    return t(`notifications.types.${n.type}`, { ...d, kind, amount })
  }
  const style = (type: string) => ICONS[type] ?? { icon: 'bell', color: 'bg-slate-100 text-slate-600' }

  return { text, style }
}
