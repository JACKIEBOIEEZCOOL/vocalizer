import { narration, type PromptName } from '../narration'
let active: (() => void) | undefined
let player: HTMLAudioElement | undefined
const clips = new Map<string, Blob>()
export function stopPrompt() {
  active?.()
}
export function playPrompt(name: PromptName, fallback?: string): Promise<void> {
  stopPrompt()
  return new Promise((resolve) => {
    let done = false,
      src = '',
      speaking = false
    const abort = new AbortController()
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      abort.abort()
      if (speaking) window.speechSynthesis?.cancel()
      if (player) {
        player.pause()
        player.onended = player.onerror = null
      }
      if (src) URL.revokeObjectURL(src)
      active = undefined
      resolve()
    }
    const timer = setTimeout(finish, 18000)
    active = finish
    const local = () => {
      if (done || speaking) return
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
        finish()
        return
      }
      speaking = true
      const utterance = new SpeechSynthesisUtterance(fallback || narration[name])
      utterance.lang = fallback && !/[\u0900-\u097F]/.test(fallback) ? 'en-IN' : 'hi-IN'
      utterance.onend = utterance.onerror = finish
      window.speechSynthesis.speak(utterance)
    }
    async function play() {
      player ??= new Audio()
      let blob = clips.get(name)
      if (!blob) {
        const response = await fetch('/api/prompt', {
          method: 'POST',
          headers: { 'X-PhirSe': '1' },
          body: name,
          signal: abort.signal,
        })
        if (!response.ok) throw Error()
        blob = await response.blob()
        clips.set(name, blob)
      }
      if (done) return
      src = URL.createObjectURL(blob)
      player.src = src
      player.onended = finish
      player.onerror = local
      await player.play()
    }
    play().catch(local)
  })
}
