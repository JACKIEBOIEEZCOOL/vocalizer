// Each sample is a window of microphone energy. This gate detects sustained
// sound, not words. Require a lower level to end than to start.
export function turnEnd(confirming: boolean) {
  const sampleMs = 50
  const onsetMs = confirming ? 100 : 200
  let voiceMs = 0
  let silenceMs = 0
  let peak = 0
  let allowLongPause = confirming

  function update(rms: number) {
    peak = Math.max(peak, rms)
    if (voiceMs < onsetMs) {
      voiceMs = rms > .012 ? voiceMs + sampleMs : Math.max(0, voiceMs - sampleMs)
      return false
    }
    const threshold = Math.min(.012, Math.max(.004, peak * .07))
    if (rms >= threshold) {
      // A student who resumed after thinking may need the same time again.
      if (silenceMs >= 800) allowLongPause = true
      silenceMs = 0
    } else {
      silenceMs += sampleMs
    }
    // "Yes ... but" can change consent. Keep the longer window for confirmation.
    return silenceMs >= (allowLongPause ? 2200 : 1500)
  }
  return { sampleMs, update }
}
