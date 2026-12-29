import type { Language } from './voice-locales'

export type Turn = {
  question: string
  language: Language
  anchor: string
  reply?: string
}

export const maxTurns = 2
export function pendingTurn(turns?: Turn[]) {
  const last = turns?.at(-1)
  return last && !last.reply ? last : undefined
}
