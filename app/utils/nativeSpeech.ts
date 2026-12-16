// Speech-to-text inside the Android app, from the app's own plugin
// (android/app/src/main/java/com/actiongroup/hr/HrSpeechPlugin.java). The Android WebView has no
// working Web Speech API, so this adapter mimics the parts of SpeechRecognition the assistant uses.

interface HrSpeechPlugin {
  start(options: { lang: string }): Promise<void>
  stop(): Promise<void>
  abort(): Promise<void>
  addListener(event: 'partial' | 'result', fn: (data: { text: string }) => void): Promise<{ remove: () => Promise<void> }>
  addListener(event: 'error', fn: (data: { error: string }) => void): Promise<{ remove: () => Promise<void> }>
  addListener(event: 'end', fn: () => void): Promise<{ remove: () => Promise<void> }>
}

let plugin: HrSpeechPlugin | null = null

/** True inside an app build that has the HrSpeech plugin. */
export async function hasNativeSpeech(): Promise<boolean> {
  const { Capacitor } = await import('@capacitor/core')
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('HrSpeech')
}

/** True inside the app (any version), where the web recognizer can't work. */
export async function isNativeApp(): Promise<boolean> {
  const { Capacitor } = await import('@capacitor/core')
  return Capacitor.isNativePlatform()
}

async function getPlugin() {
  if (!plugin) {
    const { registerPlugin } = await import('@capacitor/core')
    plugin = registerPlugin<HrSpeechPlugin>('HrSpeech')
  }
  return plugin
}

type ResultEvent = { resultIndex: number, results: Array<{ 0: { transcript: string }, isFinal: boolean }> }

/** Same shape as the web SpeechRecognition used by app/pages/assistant.vue. */
export class NativeRecognition {
  lang = 'ar-JO'
  continuous = false
  interimResults = true
  onresult: ((event: ResultEvent) => void) | null = null
  onend: (() => void) | null = null
  onerror: ((event: { error: string }) => void) | null = null

  private handles: Array<{ remove: () => Promise<void> }> = []
  private ended = false

  start() {
    void this.run()
  }

  stop() {
    void getPlugin().then(p => p.stop()).catch(() => {})
  }

  abort() {
    void getPlugin().then(p => p.abort()).catch(() => {})
  }

  private emit(text: string, isFinal: boolean) {
    this.onresult?.({ resultIndex: 0, results: [{ 0: { transcript: text }, isFinal }] })
  }

  private finish() {
    if (this.ended) return
    this.ended = true
    for (const handle of this.handles) void handle.remove()
    this.handles = []
    this.onend?.()
  }

  private async run() {
    const p = await getPlugin()
    this.handles = await Promise.all([
      p.addListener('partial', ({ text }) => this.interimResults && this.emit(text, false)),
      p.addListener('result', ({ text }) => this.emit(text, true)),
      p.addListener('error', ({ error }) => this.onerror?.({ error })),
      p.addListener('end', () => this.finish()),
    ])
    try {
      await p.start({ lang: this.lang })
    }
    catch (e) {
      const code = (e as { code?: string })?.code
      this.onerror?.({ error: code === 'PERMISSION_DENIED' ? 'not-allowed' : 'unavailable' })
      this.finish()
    }
  }
}
