// The alarm played for a new notification while the site is open: public/notification.wav
// (the same sound the phones play — android/app/src/main/res/raw/notification.wav).
// Browsers only allow sound after the user has touched the page, so the audio is unlocked on his first tap or key.

let audio: AudioContext | undefined
let sound: Promise<AudioBuffer | null> | undefined

function unlock() {
  audio ??= new AudioContext()
  if (audio.state === 'suspended') audio.resume().catch(() => {})
  sound ??= fetch('/notification.wav')
    .then(r => r.arrayBuffer())
    .then(data => audio!.decodeAudioData(data))
    .catch(() => null)
}

async function play() {
  if (!audio || !sound) return
  // Allowed without a tap in the Android app, and in a browser once the user has used the site
  if (audio.state === 'suspended') await audio.resume().catch(() => {})
  if (audio.state !== 'running') return
  const buffer = await sound
  if (!buffer) return
  const source = audio.createBufferSource()
  source.buffer = buffer
  source.connect(audio.destination)
  source.start()
}

/** Call from a component's setup: returns the function that plays the alarm. */
export function useNotificationSound() {
  // The iPhone app already plays the phone notification's own sound while open — don't play it twice
  const silent = useNativeApp() && import.meta.client && /iPhone|iPad|iPod/.test(navigator.userAgent)
  const events = ['pointerdown', 'keydown'] as const

  onMounted(() => {
    unlock() // loads the sound now; the browser may still wait for the first tap before playing it
    events.forEach(e => window.addEventListener(e, unlock))
  })
  onBeforeUnmount(() => events.forEach(e => window.removeEventListener(e, unlock)))

  return () => {
    if (!silent) void play()
  }
}
