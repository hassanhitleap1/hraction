<script setup lang="ts">
// My Profile (sketch): photo · name · email · position · department · salary · hire date
// + change password + language + salary history.
const { t, locale, setLocale } = useI18n()
const { fetch: refreshSession, session } = useUserSession()
const apiError = useApiError()
useHead({ title: () => t('nav.profile') })

const { data: me, refresh } = await useMe()
const { user } = useUserSession()
const { data: custody } = await useFetch<{ id: number, userId: number, title: string, serialNumber: string | null, acceptedAt: string | null, returnedAt: string | null }[]>('/api/custody', { default: () => [] })
const attendanceMonth = ref(thisMonth())
const attendanceQuery = computed(() => {
  const [year, month] = attendanceMonth.value.split('-').map(Number)
  const days = new Date(Date.UTC(year!, month!, 0)).getUTCDate()
  return { scope: 'mine', from: `${attendanceMonth.value}-01`, to: `${attendanceMonth.value}-${String(days).padStart(2, '0')}` }
})
const { data: attendanceRows } = await useFetch<import('~/composables/types').AttendanceItem[]>('/api/attendance', { query: attendanceQuery, default: () => [] })
const attendanceSummary = computed(() => ({
  days: new Set(attendanceRows.value?.filter(row => row.checkInAt).map(row => row.date) ?? []).size,
  minutes: attendanceRows.value?.reduce((sum, row) => {
    const breakMinutes = (row.breaks ?? []).reduce((total, item) => total + Math.max(0, (Date.parse(item.endedAt ?? new Date().toISOString()) - Date.parse(item.startedAt)) / 60_000), 0)
    return sum + Math.max(0, (row.minutes ?? 0) - breakMinutes)
  }, 0) ?? 0,
}))
const { data: salaries } = await useFetch<{ month: string, baseSalary: number, allowances: number, grossSalary: number, advances: number, deductions: number, recurring: number, net: number, paid: boolean, paidAt: string | null, paymentAmount: number | null }[]>('/api/me/salaries')

const smtp = reactive({ host: '', port: 465, username: '', password: '', secure: true })
const smtpSaving = ref(false)
const smtpMessage = ref('')
const smtpError = ref('')
async function saveSmtp() {
  smtpSaving.value = true
  smtpMessage.value = ''
  smtpError.value = ''
  try {
    await $fetch('/api/me/smtp', { method: 'PATCH', body: smtp })
    smtp.password = ''
    smtpMessage.value = 'تم حفظ إعدادات SMTP.'
  }
  catch (e) { smtpError.value = apiError(e) }
  finally { smtpSaving.value = false }
}

// Photo
const fileInput = ref<HTMLInputElement | null>(null)
const photoError = ref('')
const uploading = ref(false)
async function uploadPhoto(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  photoError.value = ''
  uploading.value = true
  const body = new FormData()
  try {
    body.append('photo', await shrinkPhoto(file))
    await $fetch('/api/me/photo', { method: 'POST', body })
    await Promise.all([refresh(), refreshSession()])
  }
  catch (e) {
    photoError.value = apiError(e)
  }
  finally {
    uploading.value = false
    if (fileInput.value) fileInput.value.value = ''
  }
}

// Change password
const pw = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' })
const pwError = ref('')
const pwDone = ref(false)
const pwSaving = ref(false)
async function changePassword() {
  pwError.value = ''
  pwDone.value = false
  if (pw.newPassword !== pw.confirmPassword) {
    pwError.value = t('errors.passwords_do_not_match')
    return
  }
  pwSaving.value = true
  try {
    await $fetch('/api/auth/change-password', { method: 'POST', body: pw })
    Object.assign(pw, { currentPassword: '', newPassword: '', confirmPassword: '' })
    pwDone.value = true
  }
  catch (e) {
    pwError.value = apiError(e)
  }
  finally {
    pwSaving.value = false
  }
}

async function changeLanguage(next: 'ar' | 'en') {
  await setLocale(next)
  await $fetch('/api/me', { method: 'PATCH', body: { locale: next } })
  await refreshSession()
}

// Push notifications: which devices receive them, turn on in this browser, send a test
const native = useNativeApp()
const { data: push, refresh: refreshDevices } = useFetch<{ pushEnabled: boolean, devices: { id: number, platform: string, updatedAt: string }[] }>('/api/devices', { server: false })
const browserPermission = ref<NotificationPermission | 'unsupported'>('unsupported')
const pushMessage = ref('')
const pushError = ref('')
const pushBusy = ref(false)
onMounted(async () => {
  if (!native && (await webPushSupported())) browserPermission.value = Notification.permission
})
async function enableBrowserPush() {
  pushError.value = ''
  pushBusy.value = true
  try {
    await registerWebPush(true)
    browserPermission.value = Notification.permission
    await refreshDevices()
  }
  catch (e) {
    pushError.value = apiError(e)
  }
  finally {
    pushBusy.value = false
  }
}
async function sendTestPush() {
  pushMessage.value = ''
  pushError.value = ''
  pushBusy.value = true
  try {
    const r = await $fetch<{ enabled: boolean, devices: number, sent: number, failed: number, errors: string[] }>('/api/devices/test', { method: 'POST' })
    if (!r.enabled) pushError.value = t('profile.pushServerOff')
    else if (!r.devices) pushError.value = t('profile.pushNoDevices')
    else if (!r.sent) pushError.value = t('profile.pushTestFailed', { errors: r.errors.join(', ') })
    else pushMessage.value = t('profile.pushTestSent', { sent: r.sent, devices: r.devices })
    await refreshDevices()
  }
  catch (e) {
    pushError.value = apiError(e)
  }
  finally {
    pushBusy.value = false
  }
}

const logout = useLogout()
</script>

<template>
  <div v-if="me" class="mx-auto max-w-lg space-y-4">
    <PageHeader :title="t('nav.profile')" back="/" />

    <!-- Photo + name -->
    <div class="card flex flex-col items-center space-y-4 p-4 text-center">
      <button type="button" class="group relative" :aria-label="t('profile.changePhoto')" :disabled="uploading" @click="fileInput?.click()">
        <UserAvatar :name="me.user.name" :src="me.user.photoUrl" :size="76" />
        <span class="absolute bottom-0 end-0 flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-white ring-4 ring-white group-hover:bg-brand-700">
          <AppIcon name="camera" :size="18" />
        </span>
      </button>
      <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" class="hidden" @change="uploadPhoto">
      <p v-if="uploading" class="mt-2 text-xs text-slate-500"><LoadingLabel :label="t('common.loading')" /></p>
      <AlertBox v-if="photoError" class="mt-3 w-full">{{ photoError }}</AlertBox>
      <h2 class="mt-3 text-xl font-bold text-slate-900">{{ me.user.name }}</h2>
      <p class="text-sm text-slate-500">{{ me.user.position || t(`roles.${me.user.role}`) }}</p>

    <!-- Details (read-only — HR edits them) -->
    <dl class="grid w-full grid-cols-2 gap-2 text-start text-sm">
      <div class="rounded-2xl bg-white p-3 shadow-sm"><dt class="text-xs text-slate-500">{{ t('profile.email') }}</dt><dd class="mt-1 truncate font-semibold">{{ me.user.email || '—' }}</dd></div>
      <div class="rounded-2xl bg-white p-3 shadow-sm"><dt class="text-xs text-slate-500">{{ t('profile.phone') }}</dt><dd class="mt-1 truncate font-semibold ltr-nums">{{ me.user.phone }}</dd></div>
      <div class="rounded-2xl bg-white p-3 shadow-sm"><dt class="text-xs text-slate-500">{{ t('profile.position') }}</dt><dd class="mt-1 truncate font-semibold">{{ me.user.position || '—' }}</dd></div>
      <div class="rounded-2xl bg-white p-3 shadow-sm"><dt class="text-xs text-slate-500">{{ t('profile.department') }}</dt><dd class="mt-1 truncate font-semibold">{{ localName(me.user.department, locale) }}</dd></div>
      <div v-if="me.user.branch" class="rounded-2xl bg-white p-3 shadow-sm"><dt class="text-xs text-slate-500">{{ t('profile.branch') }}</dt><dd class="mt-1 truncate font-semibold">{{ localName(me.user.branch, locale) }}</dd></div>
      <div class="rounded-2xl bg-white p-3 shadow-sm"><dt class="text-xs text-slate-500">{{ t('salary.base') }}</dt><dd class="mt-1 truncate font-semibold ltr-nums">{{ formatMoney(me.user.baseSalary, locale) }}</dd></div>
      <div class="rounded-2xl bg-white p-3 shadow-sm"><dt class="text-xs text-slate-500">{{ t('salary.allowances') }}</dt><dd class="mt-1 truncate font-semibold ltr-nums">{{ formatMoney(me.salary.allowances, locale) }}</dd></div>
      <div class="rounded-2xl bg-white p-3 shadow-sm"><dt class="text-xs text-slate-500">{{ t('salary.gross') }}</dt><dd class="mt-1 truncate font-semibold ltr-nums">{{ formatMoney(me.salary.grossSalary, locale) }}</dd></div>
      <div class="rounded-2xl bg-white p-3 shadow-sm"><dt class="text-xs text-slate-500">{{ t('profile.hireDate') }}</dt><dd class="mt-1 truncate font-semibold ltr-nums">{{ formatDate(me.user.hireDate) }}</dd></div>
    </dl>
    </div>
    <section class="card overflow-hidden divide-y divide-slate-100">
      <NuxtLink to="/custody" class="flex min-h-14 items-center gap-3 px-4"><AppIcon name="file" class="text-amber-600" /><span class="flex-1 font-semibold">{{ t('custody.title') }}</span><span v-if="custody?.filter(item => item.userId === user?.id && !item.returnedAt).length" class="chip bg-rose-50 text-rose-700">{{ custody.filter(item => item.userId === user?.id && !item.returnedAt).length }}</span><AppIcon name="forward" :size="17" class="text-slate-400 rtl:rotate-180" /></NuxtLink>
      <NuxtLink to="/documents" class="flex min-h-14 items-center gap-3 px-4"><AppIcon name="file" class="text-sky-600" /><span class="flex-1 font-semibold">{{ t('documents.title') }}</span><AppIcon name="forward" :size="17" class="text-slate-400 rtl:rotate-180" /></NuxtLink>
      <NuxtLink to="/notifications" class="flex min-h-14 items-center gap-3 px-4"><AppIcon name="bell" class="text-teal-600" /><span class="flex-1 font-semibold">{{ t('nav.notifications') }}</span><AppIcon name="forward" :size="17" class="text-slate-400 rtl:rotate-180" /></NuxtLink>
    </section>
    <section class="space-y-3">
      <div class="flex items-center justify-between"><h3 class="font-bold">{{ t('attendance.title') }}</h3><NuxtLink to="/attendance" class="text-sm font-semibold text-brand-700">{{ t('common.all') }}</NuxtLink></div>
      <div class="grid grid-cols-2 gap-2"><div class="card p-3 text-center"><p class="text-lg font-bold text-emerald-700">{{ attendanceSummary.days }}</p><p class="text-xs text-slate-500">{{ t('reports.present') }}</p></div><div class="card p-3 text-center"><p class="text-lg font-bold ltr-nums">{{ Math.floor(attendanceSummary.minutes / 60) }}:{{ String(attendanceSummary.minutes % 60).padStart(2, '0') }}</p><p class="text-xs text-slate-500">{{ t('attendance.totalHours') }}</p></div></div>
      <div class="card divide-y divide-slate-100 overflow-hidden"><div v-for="row in attendanceRows?.slice(0, 7)" :key="row.id" class="flex items-center gap-3 px-4 py-3"><span class="min-w-0 flex-1 text-sm font-semibold">{{ formatDate(row.date) }}</span><span class="text-xs text-slate-500 ltr-nums">{{ formatTime(row.checkInAt) }}<template v-if="row.checkOutAt"> – {{ formatTime(row.checkOutAt) }}</template></span><span class="chip bg-emerald-50 text-emerald-700">{{ row.checkOutAt ? t('attendance.in') : t('attendance.open') }}</span></div><p v-if="!attendanceRows?.length" class="p-4 text-center text-sm text-slate-500">{{ t('attendance.empty') }}</p></div>
    </section>
    <p class="px-1 text-xs text-slate-500">{{ t('profile.contactHr') }}</p>

    <!-- Salary history -->
    <div v-if="salaries?.length" class="card p-4">
      <h3 class="mb-3 font-bold text-slate-900">{{ t('profile.salaryHistory') }}</h3>
      <div class="divide-y divide-slate-100 text-sm">
        <div v-for="s in salaries" :key="s.month" class="flex items-center justify-between py-2.5">
          <span>{{ formatMonth(s.month, locale) }}</span>
          <span class="text-xs text-slate-500">
            <template v-if="s.allowances">+ {{ formatMoney(s.allowances, locale) }} </template>
            <template v-if="s.advances">− {{ formatMoney(s.advances, locale) }} </template>
            <template v-if="s.recurring">− {{ formatMoney(s.recurring, locale) }} </template>
            <template v-if="s.deductions">− {{ formatMoney(s.deductions, locale) }}</template>
          </span>
          <span class="ltr-nums font-semibold text-brand-700">{{ formatMoney(s.net, locale) }}</span>
          <span class="text-end">
            <span :class="s.paid ? 'text-emerald-700' : 'text-amber-700'">{{ s.paid ? t('payroll.paid') : t('payroll.unpaid') }}</span>
            <span v-if="s.paidAt" class="block text-xs text-slate-500">{{ formatDateTime(s.paidAt) }}</span>
          </span>
        </div>
      </div>
    </div>

    <!-- Language -->
    <div class="card p-4">
      <h3 class="mb-3 font-bold text-slate-900">{{ t('setup.language') }}</h3>
      <div class="flex gap-1 rounded-xl bg-slate-100 p-1">
        <button type="button" class="tab" :class="{ 'tab-active': locale === 'ar' }" @click="changeLanguage('ar')">العربية</button>
        <button type="button" class="tab" :class="{ 'tab-active': locale === 'en' }" @click="changeLanguage('en')">English</button>
      </div>
    </div>

    <!-- Push notifications -->
    <div v-if="!session?.impersonator" class="card space-y-3 p-4">
      <h3 class="font-bold text-slate-900">{{ t('nav.notifications') }}</h3>
      <AlertBox v-if="pushError">{{ pushError }}</AlertBox>
      <AlertBox v-if="pushMessage" type="success">{{ pushMessage }}</AlertBox>
      <p v-if="push && !push.pushEnabled" class="text-sm text-slate-500">{{ t('profile.pushServerOff') }}</p>
      <template v-else-if="push">
        <p class="text-sm text-slate-600">{{ push.devices.length ? t('profile.pushDevices', { n: push.devices.length }) : t('profile.pushNoDevices') }}</p>
        <ul v-if="push.devices.length" class="divide-y divide-slate-100 text-sm">
          <li v-for="d in push.devices" :key="d.id" class="flex justify-between py-2">
            <span>{{ t(`profile.platforms.${d.platform}`) }}</span>
            <span class="ltr-nums text-slate-500">{{ formatDate(d.updatedAt) }}</span>
          </li>
        </ul>
      </template>
      <p v-if="browserPermission === 'denied'" class="text-sm text-amber-700">{{ t('profile.pushBlocked') }}</p>
      <button v-if="browserPermission === 'default'" type="button" class="btn-primary w-full" :disabled="pushBusy" @click="enableBrowserPush">
        {{ t('profile.pushEnable') }}
      </button>
      <button v-if="push?.pushEnabled" type="button" class="btn w-full bg-slate-100 text-slate-700 hover:bg-slate-200" :disabled="pushBusy" @click="sendTestPush">
        {{ t('profile.pushTest') }}
      </button>
    </div>

    <!-- Change password -->
    <form v-if="!session?.impersonator" class="card space-y-3 p-4" @submit.prevent="saveSmtp">
      <h3 class="font-bold text-slate-900">إعدادات إرسال البريد (SMTP)</h3>
      <p class="text-sm text-slate-500">أضف إعدادات حساب البريد الذي سيُرسل منه النظام رسائل الموافقات.</p>
      <div class="grid gap-3 sm:grid-cols-2">
        <label><span class="label">SMTP Host</span><input v-model="smtp.host" class="input" required dir="ltr" placeholder="smtp.example.com"></label>
        <label><span class="label">SMTP Port</span><input v-model.number="smtp.port" class="input" required type="number" min="1" max="65535" dir="ltr"></label>
        <label><span class="label">SMTP Username</span><input v-model="smtp.username" class="input" required dir="ltr" autocomplete="username"></label>
        <label><span class="label">SMTP Password</span><input v-model="smtp.password" class="input" required type="password" autocomplete="new-password"></label>
      </div>
      <label class="flex items-center gap-2 text-sm"><input v-model="smtp.secure" type="checkbox" class="h-4 w-4 accent-brand-600"> اتصال TLS آمن (عادةً المنفذ 465)</label>
      <p v-if="smtpError" class="text-sm text-red-700">{{ smtpError }}</p>
      <p v-if="smtpMessage" class="text-sm text-emerald-700">{{ smtpMessage }}</p>
      <button class="btn-primary" :disabled="smtpSaving">{{ smtpSaving ? t('common.loading') : 'حفظ إعدادات البريد' }}</button>
    </form>

    <form v-if="!session?.impersonator" class="card space-y-3 p-4" @submit.prevent="changePassword">
      <h3 class="font-bold text-slate-900">{{ t('profile.changePassword') }}</h3>
      <AlertBox v-if="pwError">{{ pwError }}</AlertBox>
      <AlertBox v-if="pwDone" type="success">{{ t('profile.passwordChanged') }}</AlertBox>
      <div>
        <label class="label" for="current">{{ t('profile.currentPassword') }}</label>
        <input id="current" v-model="pw.currentPassword" type="password" class="input" autocomplete="current-password" required>
      </div>
      <div>
        <label class="label" for="new">{{ t('setup.newPassword') }}</label>
        <input id="new" v-model="pw.newPassword" type="password" class="input" autocomplete="new-password" required>
        <p class="mt-1.5 text-xs text-slate-500">{{ t('setup.passwordRules') }}</p>
      </div>
      <div>
        <label class="label" for="confirm">{{ t('setup.confirmPassword') }}</label>
        <input id="confirm" v-model="pw.confirmPassword" type="password" class="input" autocomplete="new-password" required>
      </div>
      <button type="submit" class="btn-primary w-full" :disabled="pwSaving">{{ t('common.save') }}</button>
    </form>

    <button type="button" class="btn w-full bg-rose-50 text-rose-700 hover:bg-rose-100" @click="logout">
      <AppIcon name="logout" :size="18" class="rtl:rotate-180" />{{ t('nav.logout') }}
    </button>
  </div>
</template>
