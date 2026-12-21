<script setup lang="ts">
type Ticket = {
  id: number
  ticketNumber: string
  requesterId: number
  departmentId: number | null
  department: { id: number, nameAr: string, nameEn: string } | null
  category: 'MAINTENANCE' | 'HARDWARE' | 'SOFTWARE' | 'NETWORK' | 'OTHER'
  description: string
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  status: 'NEW' | 'IN_PROGRESS' | 'PENDING' | 'RESOLVED' | 'CLOSED' | 'REJECTED'
  dueDate: string | null
  assigneeId: number | null
  requester: { id: number, name: string, department: { id: number, nameAr: string, nameEn: string } | null, branch: { nameAr: string, nameEn: string } | null }
  assignee: { id: number, name: string } | null
  activities: { id: number, action: string, fromValue: string | null, toValue: string, createdAt: string, actor: { name: string } }[]
  createdAt: string
  updatedAt: string
}
type Person = { id: number, name: string, role: string, departmentId: number | null }
type Department = { id: number, nameAr: string, nameEn: string }
const { t, locale } = useI18n()
const route = useRoute()
const { user } = useUserSession()
const { data: me } = await useMe()
const isIT = computed(() => user.value?.role === 'IT')
const isDirector = computed(() => user.value?.role === 'DIRECTOR')
const canManageTickets = computed(() => isIT.value || isDirector.value)
const apiError = useApiError()
useHead({ title: () => t('tickets.title') })
const { data: tickets, refresh } = await useFetch<Ticket[]>('/api/tickets', { default: () => [] })
const { data: employees } = await useFetch<Person[]>('/api/employees?active=true', { default: () => [], immediate: canManageTickets.value })
const { data: departments } = await useFetch<Department[]>('/api/departments', { default: () => [] })
const availableDepartments = computed(() => isDirector.value ? (departments.value ?? []).filter(department => department.id === me.value?.user.department?.id) : (departments.value ?? []))
const departmentStaff = computed(() => (employees.value ?? []).filter(person => person.departmentId === selected.value?.departmentId))
const query = ref('')
const categoryFilter = ref('')
const statusFilter = ref('')
const filteredTickets = computed(() => (tickets.value ?? []).filter(ticket => {
  const q = query.value.trim().toLocaleLowerCase()
  return (!q || `${ticket.ticketNumber} ${ticket.description} ${ticket.requester.name} ${ticket.assignee?.name ?? ''}`.toLocaleLowerCase().includes(q))
    && (!categoryFilter.value || ticket.category === categoryFilter.value)
    && (!statusFilter.value || ticket.status === statusFilter.value)
}))
const showForm = ref(false)
const saving = ref(false)
const error = ref('')
const form = reactive({ category: 'MAINTENANCE' as Ticket['category'], departmentId: null as number | null, dueDate: '', description: '', priority: 'MEDIUM' as Ticket['priority'] })
const selected = ref<Ticket | null>(null)
const detailStatus = ref<Ticket['status']>('NEW')
const detailAssigneeId = ref<number | null>(null)
const detailDueDate = ref('')
const savingDetails = ref(false)
const selectedFromQuery = ref(false)

function localDepartment(ticket: Ticket) {
  const department = ticket.department
  return department ? (locale.value === 'ar' ? department.nameAr : department.nameEn) : '—'
}
function dateTime(value: string) { return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) }
function activityMessage(activity: Ticket['activities'][number]) {
  if (activity.action === 'created') return t('tickets.activityActions.created', { value: t(`tickets.categories.${activity.toValue}`) })
  if (activity.action === 'status') return t('tickets.activityActions.status', { value: t(`tickets.statuses.${activity.toValue}`) })
  if (activity.action === 'dueDate') return t('tickets.activityActions.dueDate', { value: activity.toValue === 'cleared' ? t('tickets.noDueDate') : activity.toValue })
  return t('tickets.activityActions.assignee')
}
function startTicket() { Object.assign(form, { category: 'MAINTENANCE', departmentId: availableDepartments.value[0]?.id ?? null, dueDate: '', description: '', priority: 'MEDIUM' }); error.value = ''; showForm.value = true }
async function createTicket() {
  if (!form.departmentId) { error.value = t('tickets.departmentRequired'); return }
  saving.value = true; error.value = ''
  try {
    const created = await $fetch<Ticket>('/api/tickets', { method: 'POST', body: { ...form, dueDate: form.dueDate || null } })
    showForm.value = false
    await refresh()
    if (canManageTickets.value) openTicket(created)
  }
  catch (e) { error.value = apiError(e) }
  finally { saving.value = false }
}
function openTicket(ticket: Ticket) {
  selected.value = ticket
  detailStatus.value = ticket.status
  detailAssigneeId.value = ticket.assigneeId
  detailDueDate.value = ticket.dueDate?.slice(0, 10) ?? ''
  error.value = ''
}
async function saveDetails() {
  if (!selected.value) return
  savingDetails.value = true; error.value = ''
  try {
    const updated = await $fetch<Ticket>(`/api/tickets/${selected.value.id}`, { method: 'PATCH', body: { status: detailStatus.value, assigneeId: detailAssigneeId.value, dueDate: detailDueDate.value || null } })
    selected.value = updated
    await refresh()
  }
  catch (e) { error.value = apiError(e) }
  finally { savingDetails.value = false }
}
watch(tickets, (items) => {
  if (!items || selectedFromQuery.value) return
  const id = Number(route.query.id)
  const ticket = items.find(item => item.id === id)
  if (ticket) { selectedFromQuery.value = true; openTicket(ticket) }
}, { immediate: true })
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5">
    <PageHeader :title="t('tickets.title')" back="/">
      <template #actions><button type="button" class="btn-primary inline-flex items-center gap-2" @click="startTicket"><AppIcon name="plus" :size="18" />{{ t('tickets.new') }}</button></template>
    </PageHeader>
    <p class="text-sm text-slate-500">{{ canManageTickets ? t('tickets.managementHint') : t('tickets.employeeHint') }}</p>
    <p v-if="error && !selected && !showForm" class="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{{ error }}</p>

    <section v-if="showForm" class="card space-y-3 p-4">
      <h2 class="font-bold">{{ t('tickets.new') }}</h2>
      <form class="grid gap-3 sm:grid-cols-2" @submit.prevent="createTicket">
        <label><span class="label">{{ t('tickets.category') }}</span><select v-model="form.category" class="input"><option v-for="category in ['MAINTENANCE', 'HARDWARE', 'SOFTWARE', 'NETWORK', 'OTHER']" :key="category" :value="category">{{ t(`tickets.categories.${category}`) }}</option></select></label>
        <label><span class="label">{{ t('tickets.department') }}</span><select v-model="form.departmentId" class="input" required><option :value="null" disabled>{{ t('tickets.selectDepartment') }}</option><option v-for="department in availableDepartments" :key="department.id" :value="department.id">{{ locale === 'ar' ? department.nameAr : department.nameEn }}</option></select></label>
        <label><span class="label">{{ t('tickets.priority') }}</span><select v-model="form.priority" class="input"><option v-for="priority in ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']" :key="priority" :value="priority">{{ t(`tickets.priorities.${priority}`) }}</option></select></label>
        <label><span class="label">{{ t('tickets.dueDate') }}</span><input v-model="form.dueDate" class="input" type="date"></label>
        <label class="sm:col-span-2"><span class="label">{{ t('tickets.description') }}</span><textarea v-model="form.description" class="input min-h-28" :placeholder="t('tickets.descriptionPlaceholder')" minlength="5" maxlength="10000" required /></label>
        <p v-if="error" class="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 sm:col-span-2">{{ error }}</p>
        <div class="flex gap-2 sm:col-span-2"><button class="btn-primary" :disabled="saving || form.description.trim().length < 5">{{ saving ? t('common.loading') : t('common.submit') }}</button><button type="button" class="btn-secondary" @click="showForm = false">{{ t('common.cancel') }}</button></div>
      </form>
    </section>

    <section class="card grid gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_12rem_12rem_auto] sm:items-end">
      <label><span class="label">{{ t('common.search') }}</span><input v-model="query" type="search" class="input" :placeholder="t('tickets.searchPlaceholder')"></label>
      <label><span class="label">{{ t('tickets.category') }}</span><select v-model="categoryFilter" class="input"><option value="">{{ t('common.all') }}</option><option v-for="category in ['MAINTENANCE', 'HARDWARE', 'SOFTWARE', 'NETWORK', 'OTHER']" :key="category" :value="category">{{ t(`tickets.categories.${category}`) }}</option></select></label>
      <label><span class="label">{{ t('tickets.statusLabel') }}</span><select v-model="statusFilter" class="input"><option value="">{{ t('common.all') }}</option><option v-for="status in ['NEW', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED', 'REJECTED']" :key="status" :value="status">{{ t(`tickets.statuses.${status}`) }}</option></select></label>
      <button v-if="query || categoryFilter || statusFilter" type="button" class="btn-secondary" @click="query = ''; categoryFilter = ''; statusFilter = ''">{{ t('common.clear') }}</button>
    </section>

    <div class="space-y-3">
      <button v-for="ticket in filteredTickets" :key="ticket.id" type="button" class="card w-full p-4 text-start transition hover:border-brand-200 hover:shadow-md" @click="openTicket(ticket)">
        <div class="flex flex-wrap items-start gap-3">
          <div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-2"><span class="font-bold text-brand-700">{{ ticket.ticketNumber }}</span><span class="chip bg-slate-100 text-slate-700">{{ t(`tickets.categories.${ticket.category}`) }}</span><span v-if="ticket.department" class="chip bg-violet-50 text-violet-700">{{ locale === 'ar' ? ticket.department.nameAr : ticket.department.nameEn }}</span><span class="chip" :class="ticket.priority === 'CRITICAL' || ticket.priority === 'HIGH' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'">{{ t(`tickets.priorities.${ticket.priority}`) }}</span></div><p class="mt-2 line-clamp-2 text-sm text-slate-700">{{ ticket.description }}</p><p v-if="ticket.dueDate" class="mt-1 text-xs text-slate-500">{{ t('tickets.dueDate') }}: {{ ticket.dueDate.slice(0, 10) }}</p></div>
          <span class="chip shrink-0 bg-sky-50 text-sky-700">{{ t(`tickets.statuses.${ticket.status}`) }}</span>
        </div>
        <div class="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500"><span>{{ dateTime(ticket.createdAt) }}</span><template v-if="canManageTickets"><span>{{ ticket.requester.name }}</span><span>{{ t('tickets.assignee') }}: {{ ticket.assignee?.name ?? t('tickets.unassigned') }}</span></template></div>
      </button>
      <EmptyState v-if="!filteredTickets.length" icon="inbox" :text="t('tickets.empty')" />
    </div>

    <div v-if="selected" class="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-4" @click.self="selected = null" @keydown.esc="selected = null">
      <section class="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl">
        <header class="flex items-start gap-3"><div class="min-w-0 flex-1"><h2 class="text-lg font-bold">{{ selected.ticketNumber }}</h2><p class="mt-1 text-xs text-slate-500">{{ dateTime(selected.createdAt) }}<template v-if="canManageTickets"> · {{ selected.requester.name }}</template></p></div><button type="button" class="rounded-lg p-2 text-slate-500 hover:bg-slate-100" :aria-label="t('common.close')" @click="selected = null"><AppIcon name="close" :size="20" /></button></header>
        <div class="mt-4 flex flex-wrap gap-2"><span class="chip bg-slate-100 text-slate-700">{{ t(`tickets.categories.${selected.category}`) }}</span><span v-if="selected.department" class="chip bg-violet-50 text-violet-700">{{ localDepartment(selected) }}</span><span class="chip bg-amber-50 text-amber-700">{{ t(`tickets.priorities.${selected.priority}`) }}</span><span class="chip bg-sky-50 text-sky-700">{{ t(`tickets.statuses.${selected.status}`) }}</span></div>
        <p class="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">{{ selected.description }}</p>
        <div v-if="canManageTickets" class="mt-4 grid gap-3 sm:grid-cols-2">
          <label><span class="label">{{ t('tickets.statusLabel') }}</span><select v-model="detailStatus" class="input"><option v-for="status in ['NEW', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED', 'REJECTED']" :key="status" :value="status">{{ t(`tickets.statuses.${status}`) }}</option></select></label>
          <label><span class="label">{{ t('tickets.assignee') }}</span><select v-model="detailAssigneeId" class="input"><option :value="null">{{ t('tickets.unassigned') }}</option><option v-for="person in departmentStaff" :key="person.id" :value="person.id">{{ person.name }}</option></select></label>
          <label><span class="label">{{ t('tickets.dueDate') }}</span><input v-model="detailDueDate" class="input" type="date"></label>
        </div>
        <section class="mt-5"><h3 class="text-sm font-bold">{{ t('tickets.activity') }}</h3><ol class="mt-2 space-y-2 border-s-2 border-slate-100 ps-3"><li v-for="activity in selected.activities" :key="activity.id" class="text-xs text-slate-600"><span class="font-semibold">{{ activity.actor.name }}</span> · {{ activityMessage(activity) }} · {{ dateTime(activity.createdAt) }}</li></ol><p v-if="!selected.activities.length" class="mt-2 text-xs text-slate-400">{{ t('tickets.noActivity') }}</p></section>
        <p v-if="error" class="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ error }}</p>
        <footer class="mt-5 flex justify-end gap-2"><button type="button" class="btn-secondary" @click="selected = null">{{ t('common.close') }}</button><button v-if="canManageTickets" type="button" class="btn-primary" :disabled="savingDetails" @click="saveDetails">{{ savingDetails ? t('common.loading') : t('common.save') }}</button></footer>
      </section>
    </div>
  </div>
</template>
