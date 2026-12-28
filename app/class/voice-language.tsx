'use client'
import { useSyncExternalStore } from 'react'
import { languageCodes, languages, languageOf, translated, type Language } from '../languages'
import styles from './voice.module.css'

// A preference for the current tab, shared between the invitation and return page.
let current: Language | undefined
const listeners = new Set<() => void>()
const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => { listeners.delete(f) }
}
export function preferredLanguage(): Language {
  if (current) return current
  try { return languageOf(sessionStorage.getItem('phirse.voice')) } catch { return 'hi' }
}
export function useVoiceLanguage(): Language {
  return useSyncExternalStore(subscribe, preferredLanguage, () => 'hi' as Language)
}
export function VoiceLanguage({ disabled = false }: { disabled?: boolean }) {
  const code = useVoiceLanguage()
  return (
    <div className={styles.language}>
      <label>Voice language
        <select value={code} disabled={disabled} onChange={(event) => {
          current = languageOf(event.target.value)
          try { sessionStorage.setItem('phirse.voice', current) } catch { /* tab memory only */ }
          listeners.forEach(f => f())
        }}>
          {languageCodes.map(c => <option key={c} value={c} lang={c === 'od' ? 'or' : c}>{languages[c][0]}</option>)}
        </select>
      </label>
      {translated(code) && <small>Sarvam translates your speech into English for review.</small>}
    </div>
  )
}
