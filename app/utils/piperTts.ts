type PiperProgress = { loaded: number, total: number }
type PiperSession = { predict: (text: string) => Promise<Blob> }

let sessionPromise: Promise<PiperSession> | null = null
let progressListener: ((progress: PiperProgress) => void) | null = null

/**
 * Returns a Piper TTS session that loads ONNX Runtime and the phonemizer from
 * this app's /tts assets instead of the library's cdnjs defaults.
 *
 * piper-tts-web keeps a singleton `TtsSession._instance` and silently reuses it,
 * ignoring any new `wasmPaths`. An instance created earlier (an older build, an
 * HMR reload, or a failed init) would keep pointing at
 * cdnjs onnxruntime-web 1.18.0, which can't load with the bundled 1.31 runtime.
 * So the singleton is cleared before the first create, and again after a failure.
 */
export function getPiperSession(voiceId: string, onProgress?: (progress: PiperProgress) => void) {
  progressListener = onProgress ?? null
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const piper = await import('@mintplex-labs/piper-tts-web')
      const TtsSession = piper.TtsSession as unknown as { _instance?: unknown }
      TtsSession._instance = undefined

      const base = new URL(useRuntimeConfig().app.baseURL || '/', window.location.origin)
      const asset = (path: string) => new URL(path, base).href
      return await piper.TtsSession.create({
        voiceId: voiceId as any,
        wasmPaths: {
          onnxWasm: asset('tts/onnx/'),
          piperData: asset('tts/piper/piper_phonemize.data'),
          piperWasm: asset('tts/piper/piper_phonemize.wasm'),
        },
        progress: progress => progressListener?.(progress),
      })
    })().catch((error) => {
      sessionPromise = null
      import('@mintplex-labs/piper-tts-web')
        .then(piper => { (piper.TtsSession as unknown as { _instance?: unknown })._instance = undefined })
        .catch(() => {})
      throw error
    })
  }
  return sessionPromise
}
