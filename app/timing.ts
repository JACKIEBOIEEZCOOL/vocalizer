export type TimedWord = { text: string; start: number; end: number }
export type Timing = { text: string; words?: TimedWord[] }

// The transcript can be corrected before analysis. Only link a unique, exact
// phrase with known boundaries. Guessing a seek position would be misleading.
export function cueFor(timing: Timing | undefined, edited: string, quote: string, duration: number) {
  if (!timing || !quote.trim() || !duration || !Array.isArray(timing.words)) return
  const original = timing.text,
    start = original.indexOf(quote),
    end = start + quote.length
  if (
    start < 0 ||
    original.lastIndexOf(quote) !== start ||
    !edited.includes(quote) ||
    edited.indexOf(quote) !== edited.lastIndexOf(quote)
  )
    return
  let cursor = 0,
    from: number | undefined
  for (const word of timing.words) {
    if (
      typeof word?.text !== 'string' ||
      !word.text.trim() ||
      !Number.isFinite(word.start) ||
      !Number.isFinite(word.end) ||
      word.start < 0 ||
      word.end <= word.start ||
      word.end > duration + 0.15
    )
      return
    const i = original.indexOf(word.text, cursor)
    if (i < 0 || original.slice(cursor, i).trim()) return
    if (i === start) from = word.start
    cursor = i + word.text.length
    if (cursor >= end) {
      if (from === undefined || word.end <= from || /[^\s\p{P}]/u.test(original.slice(end, cursor)))
        return
      const to = Math.min(word.end, duration)
      return to > from ? [from, to] : undefined
    }
  }
}
