<script setup lang="ts">
type Task = { id: number, title: string, description: string | null, status: 'TODO' | 'IN_PROGRESS' | 'DONE', dueDate: string | null, estimatedHours: number | string | null, assigneeId: number, managerId: number, assignee: { id: number, name: string }, manager: { id: number, name: string } }
type Person = { id: number, name: string }
const { t, locale } = useI18n()
const { user } = useUserSession()
const perms = usePermissions()
const apiError = useApiError()
useHead({ title: () => t('tasks.title') })
const { data: tasks, refresh } = await useFetch<Task[]>('/api/tasks', { default: () => [] })
const { data: employees } = await useFetch<Person[]>('/api/employees?active=true', { default: () => [], immediate: perms.hasTeam.value })
const availableEmployees = computed(() => (employees.value ?? []).filter(person => person.id !== user.value?.id))
const statusList = ['TODO', 'IN_PROGRESS', 'DONE'] as const
const searchQuery = ref('')
const assigneeFilter = ref('')
const filteredTasks = computed(() => (tasks.value ?? []).filter((task) => {
  const query = searchQuery.value.trim().toLocaleLowerCase()
  const matchesText = !query || [task.title, task.description, task.assignee.name, task.manager.name].some(value => value?.toLocaleLowerCase().includes(query))
  const matchesAssignee = !assigneeFilter.value || String(task.assigneeId) === assigneeFilter.value
  return matchesText && matchesAssignee
}))
const columns = computed(() => statusList.map(status => ({ status, items: filteredTasks.value.filter(task => task.status === status) })))
const draggedTaskId = ref<number | null>(null)
const selectedTask = ref<Task | null>(null)
const showForm = ref(false)
const saving = ref(false)
const savingDetails = ref(false)
const error = ref('')
const form = reactive({ title: '', description: '', assigneeId: 0, dueDate: '', estimatedHours: null as number | null, status: 'TODO' as Task['status'] })
const detailForm = reactive({ title: '', description: '', assigneeId: 0, dueDate: '', estimatedHours: null as number | null, status: 'TODO' as Task['status'] })
function startNew(status: Task['status'] = 'TODO') { form.title = ''; form.description = ''; form.assigneeId = user.value?.id ?? 0; form.dueDate = ''; form.estimatedHours = null; form.status = status; error.value = ''; showForm.value = true }
function openTask(task: Task) {
  selectedTask.value = task
  Object.assign(detailForm, { title: task.title, description: task.description ?? '', assigneeId: task.assigneeId, dueDate: task.dueDate ? task.dueDate.slice(0, 10) : '', estimatedHours: task.estimatedHours === null ? null : Number(task.estimatedHours), status: task.status })
  error.value = ''
}
async function createTask() {
  saving.value = true; error.value = ''
  try {
    await $fetch('/api/tasks', { method: 'POST', body: { ...form, estimatedHours: form.estimatedHours || null, dueDate: form.dueDate || null, description: form.description || null } })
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
    <section class="grid gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-[minmax(0,1fr)_minmax(12rem,0.55fr)_auto] sm:items-end">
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
        <label class="sm:col-span-2"><span class="label">{{ t('tasks.description') }}</span><textarea v-model="form.description" class="input min-h-20" maxlength="10000" /></label>
        <div class="flex gap-2 sm:col-span-2"><button class="btn-primary" :disabled="saving || (perms.hasTeam.value && !employees?.length && form.assigneeId !== user?.id)">{{ t('common.save') }}</button><button type="button" class="btn-secondary" @click="showForm = false">{{ t('common.cancel') }}</button></div>
      </form>
      <p v-if="perms.hasTeam.value && !employees?.length && form.assigneeId !== user?.id" class="text-sm text-amber-700">{{ t('tasks.noEmployees') }}</p>
    </section>
    <div class="-mx-4 overflow-x-auto px-4 pb-3">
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
              <div class="flex items-start gap-2"><h3 class="min-w-0 flex-1 text-sm font-semibold leading-5 text-slate-900">{{ task.title }}</h3><button v-if="canEdit(task)" class="-me-1 -mt-1 rounded-lg p-1.5 text-slate-400 opacity-70 hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100" :aria-label="t('common.delete')" @click.stop="removeTask(task)"><AppIcon name="trash" :size="16" /></button></div>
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
        <header class="flex items-start gap-3"><div class="min-w-0 flex-1"><h2 class="text-lg font-bold text-slate-900">{{ selectedTask.title }}</h2><p class="mt-1 text-xs text-slate-500">{{ t(`tasks.status.${selectedTask.status}`) }}</p></div><button class="rounded-lg p-2 text-slate-500 hover:bg-slate-100" :aria-label="t('common.close')" @click="selectedTask = null"><AppIcon name="close" :size="20" /></button></header>
        <div class="mt-5 space-y-3">
          <label v-if="canEdit(selectedTask)" class="block"><span class="label">{{ t('tasks.taskName') }}</span><input v-model="detailForm.title" class="input" maxlength="180" required></label>
          <label v-if="canEdit(selectedTask)" class="block"><span class="label">{{ t('tasks.description') }}</span><textarea v-model="detailForm.description" class="input min-h-24" maxlength="10000" /></label>
          <label v-if="canEdit(selectedTask) && perms.hasTeam.value" class="block"><span class="label">{{ t('tasks.assignee') }}</span><select v-model.number="detailForm.assigneeId" class="input"><option :value="user?.id">{{ user?.name }} ({{ t('tasks.me') }})</option><option v-for="person in availableEmployees" :key="person.id" :value="person.id">{{ person.name }}</option></select></label>
          <div v-else class="rounded-xl bg-slate-50 p-4 text-sm"><p><span class="font-semibold">{{ t('tasks.assignee') }}:</span> {{ selectedTask.assignee.name }}</p></div>
          <p class="rounded-xl bg-slate-50 p-4 text-sm"><span class="font-semibold">{{ t('tasks.manager') }}:</span> {{ selectedTask.manager.name }}</p>
          <label class="block"><span class="label">{{ t('tasks.dueDate') }}</span><input v-if="canEdit(selectedTask)" v-model="detailForm.dueDate" type="date" class="input"><span v-else class="block rounded-xl bg-slate-50 p-3 text-sm">{{ dateLabel(selectedTask.dueDate) }}</span></label>
          <label class="block"><span class="label">{{ t('tasks.estimateTime') }}</span><div v-if="canEdit(selectedTask)" class="flex items-center gap-2"><input v-model.number="detailForm.estimatedHours" type="number" min="0.25" max="1000" step="0.25" class="input" :placeholder="t('tasks.estimatePlaceholder')"><span class="shrink-0 text-sm text-slate-500">{{ t('tasks.hoursUnit') }}</span></div><span v-else class="block rounded-xl bg-slate-50 p-3 text-sm">{{ selectedTask.estimatedHours ? `${selectedTask.estimatedHours} ${t('tasks.hoursUnit')}` : t('tasks.noEstimate') }}</span></label>
          <label class="block"><span class="label">{{ t('tasks.statusLabel') }}</span><select v-model="detailForm.status" :disabled="!canChangeStatus(selectedTask)" class="input" @change="!canEdit(selectedTask) && changeStatus(selectedTask, detailForm.status)"><option v-for="status in statusList" :key="status" :value="status">{{ t(`tasks.status.${status}`) }}</option></select></label>
        </div>
        <p v-if="error" class="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{{ error }}</p>
        <footer class="mt-5 flex justify-end gap-2"><button class="btn-secondary" @click="selectedTask = null">{{ t('common.close') }}</button><button v-if="canEdit(selectedTask)" class="btn-primary" :disabled="savingDetails || !detailForm.title.trim()" @click="saveTaskDetails">{{ savingDetails ? t('common.loading') : t('common.save') }}</button></footer>
      </section>
    </div>
  </div>
</template>

