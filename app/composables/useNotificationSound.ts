// A short two-note chime for a new notification, generated in the browser (no sound file).
// Browsers only allow sound after the user has touched the page, so the audio is unlocked on his first tap or key.

let audio: AudioContext | undefined

function unlock() {
  audio ??= new AudioContext()
  if (audio.state === 'suspended') audio.resume().catch(() => {})
}

function play() {
  if (!audio || audio.state !== 'running') return
  const start = audio.currentTime
  for (const [i, frequency] of [880, 1318.5].entries()) {
    const at = start + i * 0.15
    const note = audio.createOscillator()
    const volume = audio.createGain()
    note.frequency.value = frequency
    volume.gain.setValueAtTime(0.0001, at)
    volume.gain.exponentialRampToValueAtTime(0.25, at + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.35)
    note.connect(volume).connect(audio.destination)
    note.start(at)
    note.stop(at + 0.36)
  }
}

/** Call from a component's setup: returns the function that plays the chime. */
export function useNotificationSound() {
  // The iPhone app already plays the phone notification's own sound while open — don't play it twice
  const silent = useNativeApp() && import.meta.client && /iPhone|iPad|iPod/.test(navigator.userAgent)
  const events = ['pointerdown', 'keydown'] as const

  onMounted(() => events.forEach(e => window.addEventListener(e, unlock)))
  onBeforeUnmount(() => events.forEach(e => window.removeEventListener(e, unlock)))

  return () => {
    if (!silent) play()
  }
}
