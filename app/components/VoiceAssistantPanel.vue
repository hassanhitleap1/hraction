<script setup lang="ts">
import type { RequestItem } from '~/composables/types'

const props = withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

type AssistantAction =
  | { type: 'request', kind: 'VACATION', subtype: 'annual' | 'sick', startDate: string, endDate: string, reason?: string | null }
  | { type: 'request', kind: 'HOURLY_LEAVE', subtype: 'personal' | 'work', date: string, fromTime: string, toTime: string, reason?: string | null }
  | { type: 'request', kind: 'ADVANCE', amount: number, installments: number, reason?: string | null }
  | { type: 'deduction', userId: number, employeeName: string, amount: number, month: string, reason: string }
  | { type: 'announcement', title: string, body: string, departmentId: number | null, departmentName?: string }
type ChatMessage = { role: 'user' | 'assistant', content: string }
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: any) => void) | null
  onend: (() => void) | null
  onerror: ((event: any) => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

const { t, te, locale } = useI18n()
const apiError = useApiError()
useHead({ title: () => t('assistant.title') })

const messages = ref<ChatMessage[]>([])
const draft = ref<AssistantAction | null>(null)
const transcript = ref('')
const interim = ref('')
const textInput = ref('')
const busy = ref(false)
const active = ref(false)
const voicePending = ref(false)
const error = ref('')
const voiceProgress = ref(0)
const voiceLoading = ref(false)
const sentResult = ref<{ message: string, href: string } | null>(null)
const chatLog = ref<HTMLElement | null>(null)
let recognition: Recognition | null = null
let finalTranscript = ''
let disposed = false
let voiceSubmitTimer: ReturnType<typeof setTimeout> | null = null
let localAudio: HTMLAudioElement | null = null
let localAudioUrl: string | null = null

function clearLocalAudio() {
  if (localAudio) {
    localAudio.pause()
    localAudio.onended = null
    localAudio.onerror = null
    localAudio = null
  }
  if (localAudioUrl) URL.revokeObjectURL(localAudioUrl)
  localAudioUrl = null
}

function resumeAfterSpeech() {
  if (active.value && !draft.value && !disposed) startListening()
}

function speakWithDeviceVoice(text: string) {
  if (!('speechSynthesis' in window)) {
    resumeAfterSpeech()
    return
  }
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = locale.value === 'ar' ? 'ar-JO' : 'en-US'
  utterance.rate = locale.value === 'ar' ? 0.92 : 1
  utterance.onend = resumeAfterSpeech
  utterance.onerror = resumeAfterSpeech
  window.speechSynthesis.speak(utterance)
}

function reportJordanianVoiceFailure(reason?: unknown) {
  const detail = reason instanceof Error ? reason.message : ''
  error.value = `${t('assistant.localVoiceFailed')}${detail ? ` (${detail})` : ''}`
  resumeAfterSpeech()
}

// web: the browser's SpeechRecognition. native: the Android app's HrSpeech plugin (the WebView's
// own recognizer always fails). oldApp: an app installed before HrSpeech existed.
const speechMode = ref<'web' | 'native' | 'oldApp' | 'none'>('none')
const supported = computed(() => speechMode.value === 'web' || speechMode.value === 'native')
onMounted(async () => {
  if (await isNativeApp()) speechMode.value = await hasNativeSpeech() ? 'native' : 'oldApp'
  else if ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) speechMode.value = 'web'
})
const displayMessages = computed(() => messages.value.map((m, i) => ({ ...m, key: i })))

watch(() => [messages.value.length, interim.value, busy.value], async () => {
  await nextTick()
  if (chatLog.value) chatLog.value.scrollTop = chatLog.value.scrollHeight
}, { flush: 'post' })

function explainError(error: unknown): string {
  const e = error as { data?: { data?: { code?: string, details?: string } }, statusCode?: number }
  const info = e?.data?.data
  const translated = info?.code && te(`errors.${info.code}`)
    ? t(`errors.${info.code}`, { details: info.details })
    : apiError(error)
  return info?.details && info.code !== 'assistant_provider_rejected' ? `${translated} (${info.details})` : translated
}

async function speak(text: string) {
  if (!import.meta.client) return
  window.speechSynthesis?.cancel()
  clearLocalAudio()

  if (locale.value === 'ar') {
    voiceLoading.value = true
    voiceProgress.value = 0
    try {
      // Preferred: the local Chatterbox server (tts-server/). If it isn't running,
      // fall back to Piper, which runs in the browser and caches its voice locally.
      let wav: Blob | null = null
      try {
        wav = await $fetch<Blob>('/api/assistant/tts', {
          method: 'POST',
          body: { text },
          responseType: 'blob',
        })
      }
      catch (e) {
        console.warn('Local Chatterbox TTS unavailable, falling back to Piper.', e)
      }
      if (disposed) return
      if (!wav) {
        const session = await getPiperSession('ar_JO-kareem-medium', (progress) => {
          voiceProgress.value = progress.total > 0
            ? Math.min(100, Math.round(progress.loaded * 100 / progress.total))
            : 0
        })
        wav = await session.predict(text)
      }
      if (disposed) return
      localAudioUrl = URL.createObjectURL(wav)
      localAudio = new Audio(localAudioUrl)
      localAudio.onended = () => {
        clearLocalAudio()
        resumeAfterSpeech()
      }
      localAudio.onerror = () => {
        clearLocalAudio()
        reportJordanianVoiceFailure()
      }
      await localAudio.play()
      return
    }
    catch (e) {
      console.error('Local Arabic Piper voice failed.', e)
      clearLocalAudio()
      reportJordanianVoiceFailure(e)
    }
    finally {
      voiceLoading.value = false
    }
    return
  }

  speakWithDeviceVoice(text)
}

function stopListening() {
  if (voiceSubmitTimer) clearTimeout(voiceSubmitTimer)
  voiceSubmitTimer = null
  voicePending.value = false
  try { recognition?.abort() }
  catch { /* recognition may have already stopped */ }
  recognition = null
  interim.value = ''
}

function startListening() {
  if (!active.value || busy.value || draft.value || disposed) return
  const SpeechRecognition = speechMode.value === 'native'
    ? NativeRecognition
    : speechMode.value === 'web' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : null
  if (!SpeechRecognition) {
    error.value = unsupportedMessage()
    active.value = false
    return
  }

  const instance = new SpeechRecognition() as Recognition
  recognition = instance
  finalTranscript = ''
  let submitScheduled = false
  instance.lang = locale.value === 'ar' ? 'ar-JO' : 'en-US'
  // Keep recognition open across natural pauses so the speaker can finish a
  // thought before the quiet-period timer submits it.
  instance.continuous = true
  instance.interimResults = true
  instance.onresult = (event) => {
    let finalText = ''
    let partialText = ''
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const part = event.results[i][0]?.transcript ?? ''
      if (event.results[i].isFinal) finalText += part
      else partialText += part
    }
    finalTranscript += finalText
    interim.value = partialText
    if (partialText) {
      if (voiceSubmitTimer) clearTimeout(voiceSubmitTimer)
      voiceSubmitTimer = null
      voicePending.value = false
      submitScheduled = false
    }
    if (finalText && active.value) {
      submitScheduled = true
      voicePending.value = true
      voiceSubmitTimer = setTimeout(() => {
        voiceSubmitTimer = null
        voicePending.value = false
        const completeText = finalTranscript.trim() || interim.value.trim()
        if (completeText && active.value && !disposed) {
          stopListening()
          void sendMessage(completeText)
        }
      }, 1200)
    }
  }
  instance.onerror = (event) => {
    if (event.error !== 'aborted' && event.error !== 'no-speech') {
      error.value = event.error === 'not-allowed' ? t('assistant.permissionDenied') : t('assistant.recognitionError')
      active.value = false
    }
  }
  instance.onend = () => {
    if (recognition !== instance) return
    recognition = null
    const text = finalTranscript.trim() || interim.value.trim()
    interim.value = ''
    if (text && active.value) {
      if (voiceSubmitTimer) clearTimeout(voiceSubmitTimer)
      submitScheduled = true
      voicePending.value = true
      voiceSubmitTimer = setTimeout(() => {
        voiceSubmitTimer = null
        voicePending.value = false
        const completeText = finalTranscript.trim() || text
        if (completeText && active.value && !disposed) void sendMessage(completeText)
      }, 1200)
    }
    else if (active.value && !busy.value && !draft.value && !submitScheduled) startListening()
  }
  try {
    instance.start()
  }
  catch {
    recognition = null
    error.value = t('assistant.recognitionError')
    active.value = false
  }
}

async function sendMessage(text: string): Promise<boolean> {
  transcript.value = text
  const userMessage: ChatMessage = { role: 'user', content: text }
  messages.value.push(userMessage)
  busy.value = true
  error.value = ''
  try {
    const response = await $fetch<{ reply: string, action?: AssistantAction }>('/api/assistant/chat', {
      method: 'POST',
      body: { messages: messages.value.slice(-12), locale: locale.value === 'ar' ? 'ar' : 'en' },
    })
    messages.value.push({ role: 'assistant', content: response.reply })
    draft.value = response.action ?? null
    if (draft.value) {
      active.value = false
      stopListening()
      window.speechSynthesis?.cancel()
    }
    // In voice-command mode, keep the turn loop immediate. Generating Arabic
    // audio can take seconds (and Piper may download a large model the first time).
    if (!active.value) speak(response.reply)
    return true
  }
  catch (e) {
    error.value = explainError(e)
    if (messages.value.at(-1) === userMessage) messages.value.pop()
    active.value = false
    stopListening()
    return false
  }
  finally {
    busy.value = false
    if (active.value && !draft.value && !disposed) startListening()
  }
}

async function submitText() {
  const text = textInput.value.trim()
  if (!text || busy.value) return
  if (active.value) stopConversation()
  if (await sendMessage(text)) textInput.value = ''
}

function unsupportedMessage() {
  return speechMode.value === 'oldApp' ? t('assistant.updateApp') : t('assistant.unsupported')
}

function startConversation() {
  if (!supported.value) {
    error.value = unsupportedMessage()
    return
  }
  error.value = ''
  active.value = true
  startListening()
}

function stopConversation() {
  active.value = false
  stopListening()
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  clearLocalAudio()
}

async function confirmRequest() {
  if (!draft.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const action = draft.value
    let successMessage = ''
    let href = ''
    if (action.type === 'request') {
      const { type: _type, ...requestBody } = action
      const created = await $fetch<RequestItem>('/api/requests', { method: 'POST', body: requestBody })
      successMessage = t('assistant.requestSent')
      href = `/request/${created.id}`
    }
    else if (action.type === 'deduction') {
      const created = await $fetch<{ status: 'PENDING_HR' | 'APPLIED' }>('/api/deductions', {
        method: 'POST',
        body: { userId: action.userId, amount: action.amount, month: action.month, reason: action.reason },
      })
      successMessage = created.status === 'PENDING_HR'
        ? t('assistant.deductionPending', { name: action.employeeName })
        : t('assistant.deductionSent', { name: action.employeeName })
      href = '/deductions?scope=team'
    }
    else {
      const form = new FormData()
      form.append('title', action.title)
      form.append('body', action.body)
      if (action.departmentId !== null) form.append('departmentId', String(action.departmentId))
      const result = await $fetch<{ id: number, recipients: number }>('/api/announcements', { method: 'POST', body: form })
      successMessage = t('assistant.announcementSent', { count: result.recipients })
      href = `/announcements#a${result.id}`
    }

    sentResult.value = { message: successMessage, href }
    draft.value = null
    messages.value.push({ role: 'assistant', content: successMessage })
    speak(successMessage)
    await refreshNuxtData('me')
  }
  catch (e) {
    error.value = apiError(e)
  }
  finally {
    busy.value = false
  }
}

function cancelDraft() {
  draft.value = null
  messages.value.push({ role: 'assistant', content: t('assistant.cancelled') })
  speak(t('assistant.cancelled'))
}

onBeforeUnmount(() => {
  disposed = true
  stopConversation()
  clearLocalAudio()
})
</script>

<template>
  <div :class="props.compact ? 'flex h-full min-h-0 flex-col' : 'mx-auto max-w-4xl'">
    <PageHeader v-if="!props.compact" :title="t('assistant.title')" back="/" />
    <section class="card space-y-4 p-3 sm:space-y-5 sm:p-6 lg:p-7" :class="props.compact ? 'flex min-h-0 flex-1 flex-col overflow-hidden rounded-none border-0 shadow-none sm:rounded-2xl sm:border' : ''">
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
        <p class="min-w-0 flex-1 text-sm leading-6 text-slate-600">{{ t('assistant.intro') }}</p>
        <div class="flex shrink-0 items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200" role="status" aria-live="polite">
          <span class="h-2 w-2 rounded-full" :class="busy ? 'animate-pulse bg-amber-500' : active ? 'animate-pulse bg-rose-500' : 'bg-slate-300'" />
          {{ voiceLoading ? t('assistant.voiceLoading', { progress: voiceProgress }) : busy ? t('assistant.thinking') : voicePending ? t('assistant.preparing') : active ? t('assistant.listening') : t('assistant.start') }}
        </div>
      </div>

      <AlertBox v-if="error">{{ error }}</AlertBox>
      <p v-if="!supported" class="rounded-xl bg-sky-50 p-3 text-sm text-sky-800" role="status">{{ t('assistant.textFallback') }}</p>

      <div class="flex items-center justify-between gap-4 rounded-2xl border border-slate-100 px-4 py-3">
        <div v-if="!props.compact" class="min-w-0">
          <p class="font-semibold text-slate-800">{{ t('assistant.title') }}</p>
          <p class="mt-1 text-xs leading-5 text-slate-500">{{ active ? t('assistant.listening') : t('assistant.start') }}</p>
        </div>
        <button
          v-if="!active"
          type="button"
          class="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white shadow-md transition hover:bg-brand-800 focus:outline-none focus:ring-4 focus:ring-brand-200 disabled:opacity-50 sm:h-16 sm:w-16"
          :disabled="busy || !supported"
          :aria-label="t('assistant.start')"
          @click="startConversation"
        >
          <AppIcon name="mic" :size="34" />
        </button>
        <button
          v-else
          type="button"
          class="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white shadow-md focus:outline-none focus:ring-4 focus:ring-rose-200 sm:h-16 sm:w-16"
          :aria-label="t('assistant.stop')"
          @click="stopConversation"
        >
          <AppIcon name="mic" :size="34" />
        </button>
      </div>

      <div v-if="interim && active && !busy" class="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-950" aria-live="polite">
        <p class="mb-1 flex items-center gap-2 text-xs font-bold text-sky-700"><span class="h-2 w-2 animate-pulse rounded-full bg-sky-500" />{{ t('assistant.youSaid') }}</p>
        <p dir="auto" class="whitespace-pre-wrap">{{ interim }}</p>
      </div>

      <div ref="chatLog" class="h-[38dvh] min-h-64 max-h-[34rem] space-y-4 overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:h-[48dvh] sm:p-5" :class="props.compact ? 'min-h-0 max-h-none flex-1' : ''" :style="props.compact ? { height: 'auto', minHeight: 0 } : undefined" aria-live="polite" aria-relevant="additions text">
        <div v-if="!displayMessages.length && !busy" class="flex h-full min-h-52 flex-col items-center justify-center px-4 text-center">
          <div class="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-brand-700 shadow-sm ring-1 ring-slate-200"><AppIcon name="mic" :size="22" /></div>
          <p class="font-semibold text-slate-700">{{ t('assistant.start') }}</p>
          <p class="mt-1 max-w-sm text-sm leading-6 text-slate-500">{{ t('assistant.intro') }}</p>
        </div>

        <div v-for="message in displayMessages" :key="message.key" dir="ltr" class="flex w-full" :class="message.role === 'user' ? 'justify-end' : 'justify-start'">
          <div class="max-w-[88%] sm:max-w-[76%]">
            <p class="mb-1 px-2 text-[11px] font-bold uppercase tracking-wide text-slate-500" :class="message.role === 'user' ? 'text-end' : 'text-start'">{{ message.role === 'user' ? t('assistant.you') : t('assistant.title') }}</p>
            <div class="rounded-2xl px-4 py-3 text-sm leading-7 shadow-sm" :class="message.role === 'user' ? 'rounded-ee-md bg-brand-700 text-white' : 'rounded-es-md border border-slate-200 bg-white text-slate-800'" dir="auto">
              <p class="whitespace-pre-wrap break-words">{{ message.content }}</p>
            </div>
          </div>
        </div>

        <div v-if="busy" dir="ltr" class="flex justify-start">
          <div class="max-w-[76%]">
            <p class="mb-1 px-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">{{ t('assistant.title') }}</p>
            <div class="flex items-center gap-1 rounded-2xl rounded-es-md border border-slate-200 bg-white px-4 py-4 shadow-sm" :aria-label="t('assistant.thinking')">
              <span class="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-.2s]" />
              <span class="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-.1s]" />
              <span class="h-2 w-2 animate-bounce rounded-full bg-slate-400" />
            </div>
          </div>
        </div>
      </div>

      <form class="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4" @submit.prevent="submitText">
        <label for="assistant-message" class="mb-0 label">{{ t('assistant.writeMessage') }}</label>
        <textarea
          id="assistant-message"
          v-model="textInput"
          rows="2"
          maxlength="2000"
          class="input"
          :placeholder="t('assistant.writePlaceholder')"
          @keydown.ctrl.enter.prevent="submitText"
          @keydown.meta.enter.prevent="submitText"
        />
        <div class="flex justify-end">
          <button type="submit" class="btn-primary min-w-28" :disabled="busy || !textInput.trim()">
            {{ busy ? t('assistant.thinking') : t('assistant.send') }}
          </button>
        </div>
      </form>

      <div v-if="draft" class="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <p class="font-semibold text-amber-950">{{ t('assistant.confirmTitle') }}</p>
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm text-slate-700">
          <template v-if="draft.type === 'request' && draft.kind === 'VACATION'">
            <dt>{{ t('requests.typeOf.VACATION') }}</dt><dd>{{ t(`subtypes.${draft.subtype}`) }}</dd>
            <dt>{{ t('common.from') }}</dt><dd dir="ltr">{{ draft.startDate }}</dd>
            <dt>{{ t('common.to') }}</dt><dd dir="ltr">{{ draft.endDate }}</dd>
            <template v-if="draft.reason"><dt>{{ t('requests.reason') }}</dt><dd>{{ draft.reason }}</dd></template>
          </template>
          <template v-else-if="draft.type === 'request' && draft.kind === 'HOURLY_LEAVE'">
            <dt>{{ t('requests.typeOf.HOURLY_LEAVE') }}</dt><dd>{{ t(`subtypes.${draft.subtype}`) }}</dd>
            <dt>{{ t('requests.date') }}</dt><dd dir="ltr">{{ draft.date }}</dd>
            <dt>{{ t('requests.fromTime') }}</dt><dd dir="ltr">{{ draft.fromTime }}</dd>
            <dt>{{ t('requests.toTime') }}</dt><dd dir="ltr">{{ draft.toTime }}</dd>
            <template v-if="draft.reason"><dt>{{ t('requests.reason') }}</dt><dd>{{ draft.reason }}</dd></template>
          </template>
          <template v-else-if="draft.type === 'request' && draft.kind === 'ADVANCE'">
            <dt>{{ t('requests.typeOf.ADVANCE') }}</dt><dd>{{ t('requests.amount') }}: {{ draft.amount }}</dd>
            <dt>{{ t('requests.installments') }}</dt><dd>{{ draft.installments }}</dd>
            <template v-if="draft.reason"><dt>{{ t('requests.reason') }}</dt><dd>{{ draft.reason }}</dd></template>
          </template>
          <template v-else-if="draft.type === 'deduction'">
            <dt>{{ t('deductions.employee') }}</dt><dd>{{ draft.employeeName }}</dd>
            <dt>{{ t('requests.amount') }}</dt><dd>{{ draft.amount }}</dd>
            <dt>{{ t('deductions.month') }}</dt><dd dir="ltr">{{ draft.month }}</dd>
            <dt>{{ t('requests.reason') }}</dt><dd>{{ draft.reason }}</dd>
          </template>
          <template v-else>
            <dt>{{ t('announcements.subject') }}</dt><dd>{{ draft.title }}</dd>
            <dt>{{ t('announcements.body') }}</dt><dd class="max-h-24 overflow-y-auto whitespace-pre-wrap">{{ draft.body }}</dd>
            <dt>{{ t('announcements.audience') }}</dt><dd>{{ draft.departmentName || t('announcements.everyone') }}</dd>
          </template>
        </dl>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-primary" :disabled="busy" @click="confirmRequest">
            <LoadingLabel v-if="busy" :label="t('common.loading')" />
            <span v-else>{{ t('assistant.confirmAction') }}</span>
          </button>
          <button type="button" class="btn-secondary" :disabled="busy" @click="cancelDraft">{{ t('common.cancel') }}</button>
        </div>
      </div>

      <NuxtLink v-if="sentResult" :to="sentResult.href" class="btn-primary block text-center">{{ sentResult.message }}</NuxtLink>
      <p class="text-center text-xs text-slate-400">{{ t('assistant.fastVoiceNote') }}</p>
    </section>
  </div>
</template>
