import { decimalText } from './api/sarvam/numbers'

export type Mistake = { title: string; description: string; hint: string }
export type Lesson = {
  question: string
  answer: string
  retry: string
  retryAnswer: string
  mistakes: Mistake[]
  language: string
}

export const blankMistake = (): Mistake => ({ title: '', description: '', hint: '' })
export const blankLesson = (): Lesson => ({
  question: '', answer: '', retry: '', retryAnswer: '', mistakes: [blankMistake()], language: 'en',
})

// Compare finite decimal and fraction answers exactly, without evaluating expressions.
function rational(s: string) {
  const m = /^([+-]?)(\d+)(?:\.(\d+)|\s*\/\s*(\d+))?$/.exec(s)
  if (!m) return null
  const decimals = m[3] ?? ''
  const n = BigInt(m[2] + decimals) * BigInt(m[1] === '-' ? -1 : 1)
  const d = BigInt(m[4] ?? ('1' + '0'.repeat(decimals.length)))
  if (!d) return null
  let a = n < 0 ? -n : n, b = d
  while (b) [a,b] = [b,a % b]
  return String(n / a) + '/' + String(d / a)
}

function values(answer: string) {
  const parts = decimalText(answer).split(/[,，]/).map(part => {
    const text = part.trim().replace(/^([+-]?)\./, '$10.')
    return rational(text)
  })
  return parts.length > 0 && parts.every(Boolean) ? new Set(parts) : null
}
export function checkAnswer(input: string, key: string) {
  if (input.length > 50 || !input.trim()) return 'format'
  const expected = values(key)
  const actual = values(input)
  if (!expected || !actual) return 'format'
  for (const value of actual) if (!expected.has(value)) return 'wrong'
  return actual.size === expected.size ? 'yes' : 'more'
}

const valid = (s: unknown, max: number) => typeof s === 'string' && s.trim().length > 0 && s.length <= max
const normalize = (s: string) => decimalText(s).toLowerCase().replace(/[\s?!।.]+$/gu, '').replace(/\s/g, '')

export function lessonError(lesson: Lesson): string {
  if (!valid(lesson?.question, 360) || !valid(lesson.retry, 360))
    return 'Enter a question and a retry.'
  if (normalize(lesson.question) === normalize(lesson.retry))
    return 'Use a different retry question.'
  if ([lesson.answer, lesson.retryAnswer].some(key => !valid(key, 50) || !values(key)))
    return 'Use numbers or fractions. Separate multiple answers with commas.'
  if (checkAnswer(lesson.answer, lesson.retryAnswer) === 'yes')
    return 'Choose a retry with a different answer.'
  const groups = lesson.mistakes
  if (!Array.isArray(groups) || !groups.length || groups.length > 5 ||
      groups.some(g => !valid(g?.title, 80) || !valid(g.description, 280) || !valid(g.hint, 320)))
    return 'Complete each mistake, example and hint.'
  if (new Set(groups.map(g => normalize(g.title))).size !== groups.length)
    return 'Give each mistake a distinct name.'
  return ''
}

export function topicsFor(lesson: Lesson) {
  return [
    ...lesson.mistakes.map((g,i) => ({ id: 'mistake-' + i, ...g })),
    { id: 'ask', title: 'Ask a follow-up', description: 'The explanation needs another step.', hint: '' },
    { id: 'correct', title: 'Correct reasoning', description: 'The answer and steps match.', hint: '' },
  ]
}
