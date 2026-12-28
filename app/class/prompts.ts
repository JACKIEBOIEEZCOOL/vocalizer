import type { PromptName } from '../narration'
import { promptText } from '../languages'
import { preferredLanguage } from './voice-language'
let active: (() => void) | undefined
let player: HTMLAudioElement | undefined
const clips = new Map<string, Blob>()
export function stopPrompt() {
  active?.()
}
export function playPrompt(name: PromptName, custom?: string, language?: string): Promise<void> {
  stopPrompt()
  const code = custom && language ? language : preferredLanguage()
  const phrase = custom || promptText(preferredLanguage(), name)
  const key = code + ':' + phrase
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
      const utterance = new SpeechSynthesisUtterance(phrase)
      utterance.lang = (code === 'od' ? 'or' : code) + '-IN'
      utterance.onend = utterance.onerror = finish
      window.speechSynthesis.speak(utterance)
    }
    async function play() {
      player ??= new Audio()
      let blob = clips.get(key)
      if (!blob) {
        const response = await fetch('/api/prompt', {
          method: 'POST',
          headers: { 'X-PhirSe': '1', 'X-PhirSe-Language': code },
          body: name,
          signal: abort.signal,
        })
        if (!response.ok) throw Error()
        blob = await response.blob()
        clips.set(key, blob)
      }
      if (done) return
      src = URL.createObjectURL(blob)
      player.src = src
      player.onended = finish
      player.onerror = local
      await player.play()
    }
    if (custom) local()
    else play().catch(local)
  })
}
