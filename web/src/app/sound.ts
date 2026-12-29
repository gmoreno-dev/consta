let audio: AudioContext | undefined
let bell: OscillatorNode[] = []

/** Rings at this time. It is booked in the audio clock, so a busy page does not delay it. Must come from a tap. */
export function ringAt(time: number) {
  silence()
  const wait = (time - Date.now()) / 1000
  if (wait <= 0) return
  try {
    audio ??= new AudioContext()
    void audio.resume()
    for (const [after, pitch] of [
      [0, 880],
      [0.24, 880],
      [0.48, 1175],
    ] as const) {
      const at = audio.currentTime + wait + after
      const tone = audio.createOscillator()
      const volume = audio.createGain()
      tone.frequency.value = pitch
      volume.gain.setValueAtTime(0.0001, at)
      volume.gain.exponentialRampToValueAtTime(0.5, at + 0.02)
      volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.2)
      tone.connect(volume).connect(audio.destination)
      tone.start(at)
      tone.stop(at + 0.22)
      bell.push(tone)
    }
  } catch {} // no sound in this browser: the clock on the screen is enough
}

export function silence() {
  for (const tone of bell) tone.stop()
  bell = []
}
