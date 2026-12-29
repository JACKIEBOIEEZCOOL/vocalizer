import type { Saved } from './audio'

export type ReplyContext = { question: string; title: string; description: string }
export const exampleProblem = 'Find all real solutions to x² = 3x.'
export const batchSize = 12
const clean = (text: string) => text.normalize('NFC').trim().replace(/\s+/g, ' ')
const words = (s: string) => new Set(clean(s).toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) || [])
function overlap(a: Set<string>, b: Set<string>) {
  const common = [...a].filter(token => b.has(token)).length
  return common / Math.max(1, a.size + b.size - common)
}

// Never equate mathematical expressions by removing signs, case or exponents.
export function rankReplies(saved: Saved[], target: ReplyContext, languages: string[]) {
  const terms = words(target.title + ' ' + target.description)
  return saved.map(item => {
    const sameQuestion = !!item.question && clean(target.question) === clean(item.question)
    const sameTitle = clean(item.title) === clean(target.title)
    const sameReason = !!target.description && !!item.description && clean(item.description) === clean(target.description)
    const exact = sameQuestion && sameTitle && (sameReason || (!target.description && !item.description))
    const shared = overlap(terms, words(item.title + ' ' + (item.description || '')))
    const score = Number(exact) * 10 + Number(sameReason) * 3 + Number(sameTitle) * 2 +
      Number(sameQuestion) + shared + Number(languages.includes(item.lang)) * 1.25
    return { item, exact, score, related: sameReason || sameTitle || shared >= 0.35 }
  }).sort((a, b) => b.score - a.score || (b.item.savedAt || 0) - (a.item.savedAt || 0))
}

export function topicText(c: { title: string; question?: string; description?: string }) {
  return [c.title, c.description, c.question].filter(Boolean).join(' · ').slice(0, 750)
}
