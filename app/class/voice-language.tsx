'use client'
import { useEffect, useSyncExternalStore } from 'react'
import { Languages } from 'lucide-react'
import { languageCodes, languages, type Language } from '../voice-locales'
import { ui, locale, preference, setLocale, subscribe } from '../locale'

export function preferredLanguage(): Language {
  // Keep the original Hinglish speech default until a language is chosen.
  return preference() ?? 'hi'
}
export function useVoiceLanguage(): Language {
  return useSyncExternalStore(subscribe, preferredLanguage, () => 'hi' as Language)
}
export function useInterfaceLanguage() {
  const choice = useSyncExternalStore(subscribe, preference, () => undefined)
  useEffect(() => {
    document.documentElement.lang = choice === 'od' ? 'or' : locale()
  }, [choice])
  return choice
}

export function VoiceLanguage({ disabled = false }: { disabled?: boolean }) {
  const choice = useSyncExternalStore(subscribe, preference, () => undefined)
  const speaking = useSyncExternalStore(subscribeTurn, isSpeaking, () => false)
  return (
    <label className="languagePicker">
      <Languages size={20} aria-hidden />
      <span>{ui("Language")}</span>
      <select
        aria-label={ui('Voice language')}
        value={choice || ''}
        disabled={disabled || speaking}
        onChange={(event) => setLocale(event.target.value)}
      >
        <option disabled hidden value="">11 languages</option>
        {languageCodes.map((code) => (
          <option key={code} value={code} lang={code === 'od' ? 'or' : code}>
            {languages[code][0]}{code !== choice && code !== 'en' && code !== 'hi' && ' · ' + languages[code][1]}
          </option>
        ))}
      </select>
    </label>
  )
}

// Spoken follow-ups live below the page-level picker. Lock it for the
// whole turn so a prompt and its recording always use the same locale.
const activeTurns = new Set<symbol>()
const listeners = new Set<() => void>()
const isSpeaking = () => activeTurns.size > 0
function subscribeTurn(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function useLanguageLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    const key = Symbol()
    activeTurns.add(key)
    listeners.forEach(fn => fn())
    return () => {
      activeTurns.delete(key)
      listeners.forEach(fn => fn())
    }
  }, [active])
}
