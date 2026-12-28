import strings from './ui-strings.json'
import { languageCodes, type Language } from './voice-locales'

const listeners = new Set<() => void>()
export const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function saved(): Language | undefined {
  try {
    const stored = sessionStorage.getItem('phirse.voice')
    return languageCodes.find(code => code === stored)
  } catch { return undefined }
}

let chosen = saved()
export const preference = () => chosen
export const locale = () => chosen ?? 'en'
export function setLocale(value: string) {
  const code = languageCodes.find(c => c === value)
  if (!code || code === chosen) return
  chosen = code
  try { sessionStorage.setItem('phirse.voice', code) } catch { /* memory only */ }
  listeners.forEach(listener => listener())
}

// Only authored copy belongs here. Never translate recordings, names or user input.
export function ui(source: string) {
  const code = locale()
  if (code === 'en') return source
  const dictionary: Record<string, string> = strings[code]
  return Object.hasOwn(dictionary, source) ? dictionary[source] : source
}
