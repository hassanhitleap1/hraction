<script setup lang="ts">
type Task = { id: number, title: string, description: string | null, status: 'TODO' | 'IN_PROGRESS' | 'DONE', priority: 'LOW' | 'NORMAL' | 'HIGH', dueDate: string | null, estimatedHours: number | string | null, assigneeId: number, managerId: number, assignee: { id: number, name: string }, manager: { id: number, name: string }, checklist: { id: number, title: string, isDone: boolean }[] }
type Person = { id: number, name: string }
type TaskComment = { id: number, body: string, createdAt: string, author: { id: number, name: string } }
definePageMeta({ layout: false, middleware: 'role-layout' })
const { t, locale } = useI18n()
const { user } = useUserSession()
const perms = usePermissions()
const apiError = useApiError()
useHead({ title: () => t('tasks.title') })
const { data: tasks, refresh } = await useFetch<Task[]>('/api/tasks', { default: () => [] })
const { data: employees } = await useFetch<Person[]>('/api/employees?active=true', { default: () => [], immediate: perms.hasTeam.value })
const availableEmployees = computed(() => (employees.value ?? []).filter(person => person.id !== user.value?.id))
const statusList = ['TODO', 'IN_PROGRESS', 'DONE'] as const
const mobileStatus = ref<Task['status']>('IN_PROGRESS')
const searchQuery = ref('')
const assigneeFilter = ref('')
const filteredTasks = computed(() => (tasks.value ?? []).filter((task) => {
  const query = searchQuery.value.trim().toLocaleLowerCase()
  const matchesText = !query || [task.title, task.description, task.assignee.name, task.manager.name].some(value => value?.toLocaleLowerCase().includes(query))
  const matchesAssignee = !assigneeFilter.value || String(task.assigneeId) === assigneeFilter.value
  return matchesText && matchesAssignee
}))
const columns = computed(() => statusList.map(status => ({ status, items: filteredTasks.value.filter(task => task.status === status) })))
const mobileTasks = computed(() => filteredTasks.value.filter(task => task.status === mobileStatus.value))
watch(tasks, (value) => {
  if (value?.length && !value.some(task => task.status === mobileStatus.value)) {
    mobileStatus.value = statusList.find(status => value.some(task => task.status === status)) ?? 'TODO'
  }
}, { immediate: true })
const draggedTaskId = ref<number | null>(null)
const selectedTask = ref<Task | null>(null)
const comments = ref<TaskComment[]>([])
const commentDraft = ref('')
const commentsPending = ref(false)
const postingComment = ref(false)
const showForm = ref(false)
const saving = ref(false)
const savingDetails = ref(false)
const error = ref('')
const form = reactive({ title: '', description: '', assigneeId: 0, dueDate: '', estimatedHours: null as number | null, status: 'TODO' as Task['status'], priority: 'NORMAL' as Task['priority'], checklist: '' })
const detailForm = reactive({ title: '', description: '', assigneeId: 0, dueDate: '', estimatedHours: null as number | null, status: 'TODO' as Task['status'], priority: 'NORMAL' as Task['priority'] })
function startNew(status: Task['status'] = 'TODO') { form.title = ''; form.description = ''; form.assigneeId = user.value?.id ?? 0; form.dueDate = ''; form.estimatedHours = null; form.status = status; form.priority = 'NORMAL'; form.checklist = ''; error.value = ''; showForm.value = true }
function openTask(task: Task) {
  selectedTask.value = task
  Object.assign(detailForm, { title: task.title, description: task.description ?? '', assigneeId: task.assigneeId, dueDate: task.dueDate ? task.dueDate.slice(0, 10) : '', estimatedHours: task.estimatedHours === null ? null : Number(task.estimatedHours), status: task.status, priority: task.priority })
  error.value = ''
}
watch(selectedTask, async (task) => {
  comments.value = []
  commentDraft.value = ''
  if (!task) return
  commentsPending.value = true
  try { comments.value = await $fetch<TaskComment[]>(`/api/tasks/${task.id}/comments`) }
  catch (e) { error.value = apiError(e) }
  finally { commentsPending.value = false }
})
async function sendComment() {
  if (!selectedTask.value || !commentDraft.value.trim() || postingComment.value) return
  postingComment.value = true
  error.value = ''
  try {
    const created = await $fetch<TaskComment>(`/api/tasks/${selectedTask.value.id}/comments`, { method: 'POST', body: { body: commentDraft.value } })
    comments.value.push(created)
    commentDraft.value = ''
  }
  catch (e) { error.value = apiError(e) }
  finally { postingComment.value = false }
}
async function createTask() {
  saving.value = true; error.value = ''
  try {
    await $fetch('/api/tasks', { method: 'POST', body: { ...form, checklist: form.checklist.split('\n').map(item => item.trim()).filter(Boolean), estimatedHours: form.estimatedHours || null, dueDate: form.dueDate || null, description: form.description || null } })
    showForm.value = false; await refresh()
  } catch (e) { error.value = apiError(e) } finally { saving.value = false }
}
async function changeStatus(task: Task, status: Task['status']) {
  if (task.status === status || !canChangeStatus(task)) return
  try {
    await $fetch(`/api/tasks/${task.id}`, { method: 'PATCH', body: { status } })
    if (selectedTask.value?.id === task.id) selectedTask.value.status = status
    await refresh()
  }
  catch (e) { error.value = apiError(e) }
}
async function toggleChecklist(task: Task, item: Task['checklist'][number]) {
  try {
    await $fetch(`/api/tasks/${task.id}/checklist/${item.id}`, { method: 'PATCH', body: { isDone: !item.isDone } })
    await refresh()
    if (selectedTask.value?.id === task.id) selectedTask.value = tasks.value?.find(row => row.id === task.id) ?? null
  }
  catch (e) { error.value = apiError(e) }
}
function dropTask(status: Task['status']) {
  const task = tasks.value?.find(item => item.id === draggedTaskId.value)
  draggedTaskId.value = null
  if (task) void changeStatus(task, status)
}
async function removeTask(task: Task) {
  if (!confirm(t('tasks.confirmDelete'))) return
  try { await $fetch(`/api/tasks/${task.id}`, { method: 'DELETE' }); await refresh() }
  catch (e) { error.value = apiError(e) }
}
async function saveTaskDetails() {
  if (!selectedTask.value) return
  savingDetails.value = true
  error.value = ''
  try {
    const updated = await $fetch<Task>(`/api/tasks/${selectedTask.value.id}`, { method: 'PATCH', body: { ...detailForm, estimatedHours: detailForm.estimatedHours || null, description: detailForm.description || null, dueDate: detailForm.dueDate || null } })
    selectedTask.value = updated
    await refresh()
  }
  catch (e) { error.value = apiError(e) }
  finally { savingDetails.value = false }
}
function canEdit(task: Task) { return perms.canManage.value || task.managerId === user.value?.id }
function canChangeStatus(task: Task) { return canEdit(task) || task.assigneeId === user.value?.id }
function dateLabel(value: string | null) { return value ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(value)) : t('tasks.noDueDate') }
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5">
    <PageHeader :title="t('tasks.title')" back="/">
      <template #actions><button class="btn-primary inline-flex items-center gap-2" @click="startNew()"><AppIcon name="plus" :size="18" />{{ t('tasks.add') }}</button></template>
    </PageHeader>
    <p v-if="error" class="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{{ error }}</p>
    <section class="hidden gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(12rem,0.55fr)_auto] sm:items-end">
      <label><span class="label">{{ t('tasks.searchTasks') }}</span><input v-model="searchQuery" type="search" class="input" :placeholder="t('tasks.searchPlaceholder')"></label>
      <label><span class="label">{{ t('tasks.assignee') }}</span><select v-model="assigneeFilter" class="input"><option value="">{{ t('tasks.allAssignees') }}</option><option v-if="user" :value="String(user.id)">{{ user.name }} ({{ t('tasks.me') }})</option><option v-for="person in availableEmployees" :key="person.id" :value="String(person.id)">{{ person.name }}</option></select></label>
      <button v-if="searchQuery || assigneeFilter" class="btn-secondary" @click="searchQuery = ''; assigneeFilter = ''">{{ t('common.clear') }}</button>
    </section>
    <section v-if="showForm" class="card space-y-3 p-4">
      <h2 class="font-bold">{{ t('tasks.newTask') }}</h2>
      <form class="grid gap-3 sm:grid-cols-2" @submit.prevent="createTask">
        <label class="sm:col-span-2"><span class="label">{{ t('tasks.taskName') }}</span><input v-model="form.title" class="input" maxlength="180" required></label>
        <label><span class="label">{{ t('tasks.assignee') }}</span><select v-if="perms.hasTeam.value" v-model.number="form.assigneeId" class="input" required><option :value="user?.id">{{ user?.name }} ({{ t('tasks.me') }})</option><option v-for="person in availableEmployees" :key="person.id" :value="person.id">{{ person.name }}</option></select><span v-else class="block rounded-xl bg-slate-50 p-3 text-sm">{{ user?.name }} ({{ t('tasks.me') }})</span></label>
        <label><span class="label">{{ t('tasks.dueDate') }}</span><input v-model="form.dueDate" type="date" class="input"></label>
        <label><span class="label">{{ t('tasks.estimateTime') }}</span><div class="flex items-center gap-2"><input v-model.number="form.estimatedHours" type="number" min="0.25" max="1000" step="0.25" class="input" :placeholder="t('tasks.estimatePlaceholder')"><span class="shrink-0 text-sm text-slate-500">{{ t('tasks.hoursUnit') }}</span></div></label>
        <label class="sm:col-span-2"><span class="label">{{ t('tasks.statusLabel') }}</span><select v-model="form.status" class="input"><option v-for="status in statusList" :key="status" :value="status">{{ t(`tasks.status.${status}`) }}</option></select></label>
        <label><span class="label">{{ t('tasks.priorityLabel') }}</span><select v-model="form.priority" class="input"><option value="LOW">{{ t('tasks.priority.LOW') }}</option><option value="NORMAL">{{ t('tasks.priority.NORMAL') }}</option><option value="HIGH">{{ t('tasks.priority.HIGH') }}</option></select></label>
        <label class="sm:col-span-2"><span class="label">{{ t('tasks.checklistLabel') }}</span><textarea v-model="form.checklist" class="input min-h-20" :placeholder="t('tasks.checklistHint')" /></label>
        <label class="sm:col-span-2"><span class="label">{{ t('tasks.description') }}</span><textarea v-model="form.description" class="input min-h-20" maxlength="10000" /></label>
        <div class="flex gap-2 sm:col-span-2"><button class="btn-primary" :disabled="saving || (perms.hasTeam.value && !employees?.length && form.assigneeId !== user?.id)">{{ t('common.save') }}</button><button type="button" class="btn-secondary" @click="showForm = false">{{ t('common.cancel') }}</button></div>
      </form>
      <p v-if="perms.hasTeam.value && !employees?.length && form.assigneeId !== user?.id" class="text-sm text-amber-700">{{ t('tasks.noEmployees') }}</p>
    </section>
    <section class="space-y-3 md:hidden">
      <div class="flex gap-1 rounded-2xl bg-slate-200/70 p-1"><button v-for="status in statusList" :key="status" class="tab min-w-0 flex-1 px-2 text-xs" :class="{ 'tab-active': mobileStatus === status }" @click="mobileStatus = status">{{ t(`tasks.status.${status}`) }} <span class="ms-1 text-[10px]">{{ columns.find(column => column.status === status)?.items.length ?? 0 }}</span></button></div>
      <p v-if="!mobileTasks.length" class="card p-7 text-center text-sm text-slate-500">{{ t('tasks.empty') }}</p>
      <button v-for="task in mobileTasks" :key="task.id" type="button" class="card block w-full p-4 text-start" @click="openTask(task)">
        <div class="flex items-start gap-2"><span class="min-w-0 flex-1 font-bold">{{ task.title }}</span><span class="chip" :class="task.priority === 'HIGH' ? 'bg-rose-50 text-rose-700' : task.priority === 'LOW' ? 'bg-slate-100 text-slate-600' : 'bg-sky-50 text-sky-700'">{{ t(`tasks.priority.${task.priority}`) }}</span></div>
        <p v-if="task.description" class="mt-2 line-clamp-2 text-sm leading-5 text-slate-500">{{ task.description }}</p>
        <div class="mt-3 flex items-center gap-3 text-xs text-slate-500"><span v-if="task.checklist.length" class="flex-1">{{ task.checklist.filter(item => item.isDone).length }}/{{ task.checklist.length }}</span><span v-if="task.dueDate">{{ dateLabel(task.dueDate) }}</span><span v-if="task.estimatedHours">{{ task.estimatedHours }} {{ t('tasks.hoursUnit') }}</span></div>
      </button>
    </section>
    <div class="-mx-4 hidden overflow-x-auto px-4 pb-3 md:block">
      <div class="flex min-h-[60vh] min-w-max items-start gap-3">
        <section v-for="column in columns" :key="column.status" class="w-[min(86vw,320px)] shrink-0 rounded-2xl bg-slate-100 p-2.5 sm:w-80" @dragover.prevent @drop.prevent="dropTask(column.status)">
          <header class="mb-2 flex items-center gap-2 px-2 py-2">
            <span class="h-2.5 w-2.5 rounded-full" :class="column.status === 'TODO' ? 'bg-slate-400' : column.status === 'IN_PROGRESS' ? 'bg-sky-500' : 'bg-emerald-500'" />
            <h2 class="flex-1 text-sm font-bold text-slate-800">{{ t(`tasks.status.${column.status}`) }}</h2>
            <span class="rounded-md bg-white/80 px-2 py-0.5 text-xs font-semibold text-slate-500">{{ column.items.length }}</span>
            <button class="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-brand-700" :aria-label="t('tasks.add')" @click="startNew(column.status)"><AppIcon name="plus" :size="17" /></button>
          </header>
          <div class="space-y-2.5">
            <article v-for="task in column.items" :key="task.id" :draggable="canChangeStatus(task)" class="group cursor-pointer rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-slate-300 hover:shadow-md active:cursor-grabbing" :class="draggedTaskId === task.id ? 'opacity-40' : ''" @dragstart="draggedTaskId = task.id" @dragend="draggedTaskId = null" @click="openTask(task)">
              <div class="flex items-start gap-2"><h3 class="min-w-0 flex-1 text-sm font-semibold leading-5 text-slate-900">{{ task.title }}</h3><span class="chip shrink-0" :class="task.priority === 'HIGH' ? 'bg-rose-50 text-rose-700' : task.priority === 'LOW' ? 'bg-slate-100 text-slate-600' : 'bg-sky-50 text-sky-700'">{{ t(`tasks.priority.${task.priority}`) }}</span><button v-if="canEdit(task)" class="-me-1 -mt-1 rounded-lg p-1.5 text-slate-400 opacity-70 hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100" :aria-label="t('common.delete')" @click.stop="removeTask(task)"><AppIcon name="trash" :size="16" /></button></div>
              <p v-if="task.description" class="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">{{ task.description }}</p>
              <div class="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <div class="flex min-w-0 items-center gap-1.5 text-xs text-slate-600"><UserAvatar :name="task.assignee.name" :size="25" /><span class="truncate">{{ task.assignee.name }}</span></div>
                <div class="flex shrink-0 items-center gap-1.5"><span v-if="task.estimatedHours" class="rounded-md bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-700">{{ task.estimatedHours }} {{ t('tasks.hoursUnit') }}</span><span v-if="task.dueDate" class="rounded-md bg-slate-50 px-2 py-1 text-[11px] text-slate-500">{{ dateLabel(task.dueDate) }}</span></div>
              </div>
              <p class="mt-2 truncate text-[11px] text-slate-400">{{ t('tasks.manager') }}: {{ task.manager.name }}</p>
            </article>
            <p v-if="!column.items.length" class="rounded-xl border-2 border-dashed border-slate-200 px-3 py-7 text-center text-xs text-slate-400">{{ t('tasks.empty') }}</p>
          </div>
        </section>
      </div>
    </div>
    <div v-if="selectedTask" class="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-4" @click.self="selectedTask = null" @keydown.esc="selectedTask = null">
      <section class="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl">
        <header class="flex items-start gap-3"><div class="min-w-0 flex-1"><h2 class="text-lg font-bold text-slate-900">{{ selectedTask.title }}</h2><p class="mt-1 text-xs text-slate-500">{{ t(`tasks.status.${selectedTask.status}`) }}</p></div><span class="chip shrink-0" :class="selectedTask.priority === 'HIGH' ? 'bg-rose-50 text-rose-700' : selectedTask.priority === 'LOW' ? 'bg-slate-100 text-slate-600' : 'bg-sky-50 text-sky-700'">{{ t(`tasks.priority.${selectedTask.priority}`) }}</span><button class="rounded-lg p-2 text-slate-500 hover:bg-slate-100" :aria-label="t('common.close')" @click="selectedTask = null"><AppIcon name="close" :size="20" /></button></header>
        <div class="mt-5 space-y-3">
          <label v-if="canEdit(selectedTask)" class="block"><span class="label">{{ t('tasks.taskName') }}</span><input v-model="detailForm.title" class="input" maxlength="180" required></label>
          <label v-if="canEdit(selectedTask)" class="block"><span class="label">{{ t('tasks.description') }}</span><textarea v-model="detailForm.description" class="input min-h-24" maxlength="10000" /></label>
          <label v-if="canEdit(selectedTask) && perms.hasTeam.value" class="block"><span class="label">{{ t('tasks.assignee') }}</span><select v-model.number="detailForm.assigneeId" class="input"><option :value="user?.id">{{ user?.name }} ({{ t('tasks.me') }})</option><option v-for="person in availableEmployees" :key="person.id" :value="person.id">{{ person.name }}</option></select></label>
          <div v-else class="rounded-xl bg-slate-50 p-4 text-sm"><p><span class="font-semibold">{{ t('tasks.assignee') }}:</span> {{ selectedTask.assignee.name }}</p></div>
          <p class="rounded-xl bg-slate-50 p-4 text-sm"><span class="font-semibold">{{ t('tasks.manager') }}:</span> {{ selectedTask.manager.name }}</p>
          <label class="block"><span class="label">{{ t('tasks.dueDate') }}</span><input v-if="canEdit(selectedTask)" v-model="detailForm.dueDate" type="date" class="input"><span v-else class="block rounded-xl bg-slate-50 p-3 text-sm">{{ dateLabel(selectedTask.dueDate) }}</span></label>
          <label class="block"><span class="label">{{ t('tasks.estimateTime') }}</span><div v-if="canEdit(selectedTask)" class="flex items-center gap-2"><input v-model.number="detailForm.estimatedHours" type="number" min="0.25" max="1000" step="0.25" class="input" :placeholder="t('tasks.estimatePlaceholder')"><span class="shrink-0 text-sm text-slate-500">{{ t('tasks.hoursUnit') }}</span></div><span v-else class="block rounded-xl bg-slate-50 p-3 text-sm">{{ selectedTask.estimatedHours ? `${selectedTask.estimatedHours} ${t('tasks.hoursUnit')}` : t('tasks.noEstimate') }}</span></label>
          <label class="block"><span class="label">{{ t('tasks.statusLabel') }}</span><select v-model="detailForm.status" :disabled="!canChangeStatus(selectedTask)" class="input" @change="!canEdit(selectedTask) && changeStatus(selectedTask, detailForm.status)"><option v-for="status in statusList" :key="status" :value="status">{{ t(`tasks.status.${status}`) }}</option></select></label>
          <label v-if="canEdit(selectedTask)" class="block"><span class="label">{{ t('tasks.priorityLabel') }}</span><select v-model="detailForm.priority" class="input"><option value="LOW">{{ t('tasks.priority.LOW') }}</option><option value="NORMAL">{{ t('tasks.priority.NORMAL') }}</option><option value="HIGH">{{ t('tasks.priority.HIGH') }}</option></select></label>
          <section v-if="selectedTask.checklist.length" class="rounded-xl bg-slate-50 p-3">
            <h3 class="mb-2 text-sm font-semibold">{{ t('tasks.checklistLabel') }}</h3>
            <label v-for="item in selectedTask.checklist" :key="item.id" class="flex min-h-10 cursor-pointer items-center gap-2 border-b border-slate-200 last:border-0">
              <input type="checkbox" class="h-4 w-4 rounded accent-brand-600" :checked="item.isDone" @change="toggleChecklist(selectedTask!, item)">
              <span class="text-sm" :class="item.isDone ? 'text-slate-400 line-through' : 'text-slate-700'">{{ item.title }}</span>
            </label>
          </section>
          <section class="space-y-3 border-t border-slate-100 pt-4">
            <h3 class="text-sm font-bold">{{ t('tasks.comments') }}</h3>
            <LoadingState v-if="commentsPending" :label="t('common.loading')" />
            <div v-else-if="comments.length" class="max-h-48 space-y-2 overflow-y-auto">
              <article v-for="comment in comments" :key="comment.id" class="max-w-[90%] rounded-2xl p-3 text-sm" :class="comment.author.id === user?.id ? 'ms-auto bg-teal-50 text-slate-800' : 'me-auto bg-slate-100 text-slate-800'">
                <p class="mb-1 text-[11px] font-semibold text-slate-500">{{ comment.author.name }} · {{ formatDateTime(comment.createdAt) }}</p>
                <p class="whitespace-pre-line">{{ comment.body }}</p>
              </article>
            </div>
            <form class="flex items-end gap-2" @submit.prevent="sendComment"><textarea v-model="commentDraft" class="input min-h-11 resize-none" rows="1" maxlength="5000" :placeholder="t('tasks.commentPlaceholder')" /><button class="btn-primary min-h-11 px-3" :disabled="postingComment || !commentDraft.trim()" :aria-label="t('common.submit')"><LoadingLabel v-if="postingComment" :label="t('common.loading')" /><AppIcon v-else name="forward" :size="18" class="rtl:rotate-180" /></button></form>
          </section>
        </div>
        <p v-if="error" class="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ error }}</p>
        <footer class="mt-5 grid grid-cols-2 gap-2"><button v-if="canChangeStatus(selectedTask) && selectedTask.status !== 'DONE'" class="btn-success col-span-2" @click="changeStatus(selectedTask, 'DONE')">{{ t('tasks.markComplete') }}</button><button v-if="canChangeStatus(selectedTask) && selectedTask.status !== 'IN_PROGRESS' && selectedTask.status !== 'DONE'" class="btn-secondary col-span-2" @click="changeStatus(selectedTask, 'IN_PROGRESS')">{{ t('tasks.status.IN_PROGRESS') }}</button><button class="btn-secondary" @click="selectedTask = null">{{ t('common.close') }}</button><button v-if="canEdit(selectedTask)" class="btn-primary" :disabled="savingDetails || !detailForm.title.trim()" @click="saveTaskDetails">{{ savingDetails ? t('common.loading') : t('common.save') }}</button></footer>
      </section>
    </div>
  </div>
</template>

