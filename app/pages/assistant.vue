<script setup lang="ts">
import type { RequestItem } from '~/composables/types'

type VacationDraft = {
  kind: 'VACATION'
  subtype: 'annual' | 'sick'
  startDate: string
  endDate: string
  reason?: string | null
}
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
const draft = ref<VacationDraft | null>(null)
const transcript = ref('')
const interim = ref('')
const textInput = ref('')
const busy = ref(false)
const active = ref(false)
const error = ref('')
const voiceProgress = ref(0)
const voiceLoading = ref(false)
const sentRequest = ref<RequestItem | null>(null)
let recognition: Recognition | null = null
let finalTranscript = ''
let disposed = false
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
  instance.lang = locale.value === 'ar' ? 'ar-JO' : 'en-US'
  instance.continuous = false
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
    interim.value = ''
    const text = finalTranscript.trim()
    if (text && active.value) void sendMessage(text)
    else if (active.value && !busy.value && !draft.value) startListening()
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
    const response = await $fetch<{ reply: string, request?: VacationDraft }>('/api/assistant/chat', {
      method: 'POST',
      body: { messages: messages.value.slice(-12), locale: locale.value === 'ar' ? 'ar' : 'en' },
    })
    messages.value.push({ role: 'assistant', content: response.reply })
    draft.value = response.request ?? null
    if (draft.value) {
      active.value = false
      stopListening()
      window.speechSynthesis?.cancel()
    }
    speak(response.reply)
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
    const created = await $fetch<RequestItem>('/api/requests', { method: 'POST', body: draft.value })
    sentRequest.value = created
    draft.value = null
    messages.value.push({ role: 'assistant', content: t('assistant.sent') })
    speak(t('assistant.sent'))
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
  <div class="mx-auto max-w-2xl">
    <PageHeader :title="t('assistant.title')" back="/" />
    <section class="card space-y-5 p-5 sm:p-7">
      <p class="text-sm leading-6 text-slate-600">{{ t('assistant.intro') }}</p>

      <AlertBox v-if="error">{{ error }}</AlertBox>
      <p v-if="!supported" class="rounded-xl bg-sky-50 p-3 text-sm text-sky-800" role="status">{{ t('assistant.textFallback') }}</p>

      <div class="flex flex-col items-center gap-3 py-3">
        <button
          v-if="!active"
          type="button"
          class="flex h-20 w-20 items-center justify-center rounded-full bg-brand-700 text-white shadow-lg transition hover:bg-brand-800 focus:outline-none focus:ring-4 focus:ring-brand-200 disabled:opacity-50"
          :disabled="busy || !supported"
          :aria-label="t('assistant.start')"
          @click="startConversation"
        >
          <AppIcon name="mic" :size="34" />
        </button>
        <button
          v-else
          type="button"
          class="flex h-20 w-20 animate-pulse items-center justify-center rounded-full bg-rose-600 text-white shadow-lg focus:outline-none focus:ring-4 focus:ring-rose-200"
          :aria-label="t('assistant.stop')"
          @click="stopConversation"
        >
          <AppIcon name="mic" :size="34" />
        </button>
        <p class="text-sm font-semibold text-slate-700">
          {{ voiceLoading ? t('assistant.voiceLoading', { progress: voiceProgress }) : busy ? t('assistant.thinking') : active ? t('assistant.listening') : t('assistant.start') }}
        </p>
      </div>

      <div v-if="transcript || interim" class="rounded-xl bg-slate-50 p-4 text-sm leading-6" aria-live="polite">
        <p class="mb-1 text-xs font-semibold text-slate-500">{{ t('assistant.youSaid') }}</p>
        <p>{{ transcript }}<span class="text-slate-400">{{ interim }}</span></p>
      </div>

      <div v-if="displayMessages.length" class="max-h-80 space-y-3 overflow-y-auto rounded-xl border border-slate-100 p-3" aria-live="polite">
        <div v-for="message in displayMessages" :key="message.key" class="rounded-lg p-3 text-sm leading-6" :class="message.role === 'user' ? 'bg-brand-50 text-slate-800' : 'bg-slate-50 text-slate-700'">
          <p class="mb-1 text-xs font-semibold text-slate-500">{{ message.role === 'user' ? t('assistant.you') : t('assistant.title') }}</p>
          {{ message.content }}
        </div>
      </div>

      <form class="space-y-2 border-t border-slate-100 pt-4" @submit.prevent="submitText">
        <label for="assistant-message" class="label">{{ t('assistant.writeMessage') }}</label>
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
          <button type="submit" class="btn-primary" :disabled="busy || !textInput.trim()">
            {{ busy ? t('assistant.thinking') : t('assistant.send') }}
          </button>
        </div>
      </form>

      <div v-if="draft" class="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p class="font-semibold text-amber-950">{{ t('assistant.confirmTitle') }}</p>
        <dl class="grid grid-cols-2 gap-2 text-sm text-slate-700">
          <dt>{{ t('requests.typeOf.VACATION') }}</dt><dd>{{ t(`subtypes.${draft.subtype}`) }}</dd>
          <dt>{{ t('common.from') }}</dt><dd dir="ltr">{{ draft.startDate }}</dd>
          <dt>{{ t('common.to') }}</dt><dd dir="ltr">{{ draft.endDate }}</dd>
          <template v-if="draft.reason"><dt>{{ t('requests.reason') }}</dt><dd>{{ draft.reason }}</dd></template>
        </dl>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-primary" :disabled="busy" @click="confirmRequest">{{ busy ? t('common.loading') : t('assistant.confirm') }}</button>
          <button type="button" class="btn-secondary" :disabled="busy" @click="cancelDraft">{{ t('common.cancel') }}</button>
        </div>
      </div>

      <NuxtLink v-if="sentRequest" :to="`/request/${sentRequest.id}`" class="btn-primary block text-center">{{ t('assistant.openRequest') }}</NuxtLink>
      <p class="text-center text-xs text-slate-400">{{ t('assistant.localVoiceNote') }}</p>
    </section>
  </div>
</template>
