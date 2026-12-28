// Dictation is independent of the answer key. Only suggest numbers actually spoken.
const groups = [
  'zero shunya sunya जीरो ज़ीरो शून्य',
  'one ek एक वन',
  'two दो टू',
  'three teen तीन थ्री',
  'four chaar char चार फोर',
  'five paanch पांच पाँच फाइव',
  'six chhe छह सिक्स',
  'seven saat सात सेवन',
  'eight aath आठ एट',
  'nine nau नौ नाइन',
  'ten das दस टेन',
]
const digits = new Map(
  groups.flatMap((s, n) => s.split(' ').map((w) => [w.normalize('NFC'), String(n)] as const)),
)
const number = String.raw`-?\d+(?:\.\d+)?`
const list = String.raw`${number}(?:\s*(?:,\s*(?:and\s+)?|\s+(?:and|or|aur|और|या|ya)\s+)\s*(?:[xy]\s*(?:=|equals?|is)\s*)?${number})*`
const direct = new RegExp(
  String.raw`^(?:the |my |mera |मेरा |mere |मेरे )?(?:(?:final )?(?:answers?|solutions?|roots?|जवाब|उत्तर|आंसर|सॉल्यूशन|हल)(?:\s+(?:is|are|hai|है|हैं|equals?))?\s*[:=]?\s*|(?:i |we )?(?:only )?(?:got|found|wrote|chose|kept|picked)(?: only)?\s+|(?:[xy]|एक्स|वाई)\s*(?:=|is|equals?(?: to)?|इक्वल(?: टू)?)\s*)?(?:(?:मैंने |maine )?(?:only |सिर्फ़? |sirf ))?(${list})(?:\s+(?:hai|है|हैं|aaya|आया|मिला|बचा|bacha|likha|लिखा|आए|aaye|is my answer))?$`,
  'u',
)
function normalize(raw: string) {
  return raw
    .normalize('NFC')
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))
    .replace(/[\p{Letter}\p{Mark}]+/gu, (w) => digits.get(w) ?? w)
    .replace(/(?:\bminus\b|\bnegative\b|माइनस|ऋण|−)\s*(?=\d)/gu, '-')
    .replace(/\bcomma\b|कॉमा/g, ',')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[।.!]+$/u, '')
    .trim()
}
export function spokenAnswer(raw: string): string {
  const text = normalize(raw)
  const candidates = new Set<string>()
  if (/(?:\b(?:actually|sorry|maybe|might|perhaps|changed|i mean|or maybe)\b|शायद|[?])/u.test(text))
    return ''
  const fragments = text
    .split(
      /\s*(?:[।;!]|\.(?!\d)|,(?!\s*(?:-?\d|and |और ))|\b(?:because|since|so|therefore|thus|toh|isliye|kyunki|but|par|lekin|by (?=(?:dividing|cancelling|canceling|factoring))|and (?=(?:i |we )?(?:got|found|kept|wrote|chose|picked|only)))\b|क्योंकि|इसलिए|तो |लेकिन | पर )\s*/u,
    )
    .filter(Boolean)
  // A final declaration can include working with other values, e.g.
  // "I checked three and got nine. My answer is three."
  const finalPart = fragments.at(-1) ?? ''
  const last = direct.exec(finalPart)
  if (
    last &&
    /(?:answer|जवाब|उत्तर|आंसर|wrote|kept|picked|chose|लिखा|likha|बचा|bacha)/u.test(finalPart)
  ) {
    const result = last[1].match(new RegExp(number, 'g'))?.join(', ') ?? ''
    if (result.length <= 50) return result
  }
  if (
    /(?:\b(?:but|instead|except|not|never|no|didn't|didn’t|nahi|nahin|lekin|par)\b|नहीं|नही|लेकिन|पर |मगर)/u.test(
      text,
    )
  )
    return ''
  // A reason after "because" can mention discarded values. Only use the number(s)
  // in the explicit declaration before it, without trying to solve the equation.
  const before = text.split(/\s+(?:because|kyunki|क्योंकि)\s+/u)
  if (before.length === 2) {
    const initial = direct.exec(before[0].replace(/,$/, ''))
    if (
      initial &&
      initial[1] !== before[0] &&
      !/(?:also found|also got|भी मिला|भी आया)/u.test(before[1])
    ) {
      const result = initial[1].match(new RegExp(number, 'g'))?.join(', ') ?? ''
      if (result.length <= 50) return result
    }
  }
  if (/\b(?:exclude\w*|reject\w*|discard\w*|ignore\w*)\b/u.test(text)) return ''
  for (const part of fragments) {
    const declaration = direct.exec(part)
    if (!declaration) continue
    if (fragments.length > 1 && declaration[1] === part && part !== fragments[0]) continue
    const values = declaration[1].match(new RegExp(number, 'g')) ?? []
    if (values.length <= 5) candidates.add(values.join(', '))
  }
  if (candidates.size !== 1) return ''
  const answer = Array.from(candidates)[0]
  if (answer.length > 50) return ''
  // Don't silently omit a second value outside the declaration.
  if ((text.match(new RegExp(number, 'g')) ?? []).some((n) => !answer.split(', ').includes(n))) return ''
  return answer
}
export function heardNumbers(raw: string): string[] {
  const found = normalize(raw).match(new RegExp(number, 'g')) ?? []
  return Array.from(new Set(found.filter((n) => n.length <= 10))).slice(0, 6)
}
// Use the words the selected voice actually prompts for. Keep qualifiers and
// question marks, since only a whole affirmative utterance can authorize send.
type Commands = readonly [string, string, string, string]
function command(raw: string, words: Commands) {
  const clean = (s: string) => s.normalize('NFC').trim().toLowerCase()
  const text = raw.normalize('NFC').trim()
  const head = text.match(/^[^\s,.!।]+/u)?.[0] ?? ''
  const rest = text.slice(head.length).replace(/^[\s,.!।]+/u, '')
  if (!rest && clean(head) === clean(words[2])) return { intent: 'yes', rest } as const
  if (clean(head) === clean(words[3])) return { intent: 'no', rest } as const
  return { intent: 'unclear', rest: text } as const
}
export function confirmation(raw: string, words?: Commands) {
  if (words) {
    const { intent } = command(raw, words)
    if (intent !== 'unclear') return intent
  }
  const text = raw
    .normalize('NFC')
    .toLowerCase()
    .replace(/[.,!।\-]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
  // Only an unambiguous affirmative can send. "Yes, but..." must never submit.
  if (
    /^(?:(?:yes|yeah|yep|haan|han|हाँ|हां|बिल्कुल|सही|sahi|correct|right|send|send it|भेज दो|भेजो|bhej do|that’s right|that's right|that is right|सही है|sahi hai|येस|यस|हाँ जी|हां जी|जी हाँ|जी हां|haan ji|ji haan)(?: |$)){1,4}$/u.test(
      text,
    )
  )
    return 'yes'
  if (/^(?:nahi|nahin|nhi|no|nope|नहीं|नही|गलत|galat|wrong|नो)(?:\s|$)/u.test(text)) return 'no'
  return 'unclear'
}
export function corrected(raw: string, words?: Commands) {
  if (words) {
    const turn = command(raw, words)
    if (turn.intent === 'no') return turn.rest
  }
  return raw.replace(/^\s*(?:nahi|nahin|nhi|no|nope|नहीं|नही|गलत|galat|wrong|नो)[\s,.!।]*/iu, '').trim()
}

export function withheld(text: string) {
  const full = normalize(text)
  if (/\b(?:crossed (?:it |that |them |[\d.]+ )?out|erased|withdrew|no answer|changed my mind|maybe|perhaps)\b|शायद|मिटा दिया|काट दिया था/u.test(full))
    return true
  // "I tried 3 and got 9" is a check. An explicit final declaration can follow it.
  if (/\b(?:tried|tested|checked|substituted|plugged in)\b|डाला|जाँचा|जांचा/iu.test(full) &&
      !/\b(?:answers?|wrote|solutions?|roots?)\b|जवाब|उत्तर|आंसर|लिखा/iu.test(full)) return true
  return false
}

// Sarvam selects the phrase. The local parser can convert only its verbatim words.
// Keep the full utterance in scope so a clipped quote can't hide a retraction.
export function quotedAnswer(text: string, quote: string, previous = ''): string {
  if (!quote || quote === '?') return ''
  const full = normalize(text)
  if (withheld(text)) return ''
  if (quote === 'KEEP') {
    // A bare "no" or an unclear correction must never resurrect an old answer.
    return /^(?:i )?(?:factored|factorised|factorized|divided by x|cancelled x|canceled x)(?: instead)?$|^(?:मैंने |maine )?(?:factor|फैक्टर) (?:किया|kiya)$/u.test(normalize(corrected(text)))
      && confirmation(text) === 'no' ? previous : ''
  }
  const index = text.indexOf(quote)
  if (index === -1) return ''
  const before = text.slice(0, index)
  const after = text.slice(index + quote.length)
  if (/[\p{Letter}\p{Mark}\d.−-]$|(?:\bminus|\bnegative|माइनस|ऋण|−|-)\s*$/iu.test(before) ||
      /^[\p{Letter}\p{Mark}\d]|^\.\d/u.test(after)) return ''
  const phrase = quote.replace(/[।.!]+$/u, '')
  let parsed = /^(?:half|one half|आधा|aadha)$/iu.test(phrase) ? '0.5' : spokenAnswer(phrase)
  // Some exact quotes include trailing prose. Only trim it when the quote
  // starts with the sole numeric token of a written-answer declaration.
  // Never search arbitrary reasoning for a plausible answer.
  if (!parsed && before.trim() && !after.trim() && /(?:\b(?:wrote|answer|kept|picked|chose|likha)\b|लिखा|जवाब|उत्तर|आंसर)/u.test(full)) {
    const tokens = full.match(new RegExp(number, 'g')) ?? []
    const prefix = new RegExp('^(' + number + ')\\s+').exec(normalize(phrase))
    if (tokens.length === 1 && prefix?.[1] === tokens[0] &&
        !/[?+*/=<>]|\b(?:not|never|no|or|plus|minus|over|times|reject\w*|discard\w*)\b|या |हटाया|मिटाया/u.test(full))
      parsed = tokens[0]
  }
  if (!parsed || parsed.length > 50) return ''
  const numbers = parsed.split(', ').map(Number)
  if (numbers.length > 5 || numbers.some(n => !Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER)) return ''
  if (dropsValue(text, numbers)) return ''
  const result = [...new Set(numbers)].sort((a,b) => a-b).join(', ')
  return result.length <= 50 && !result.includes('e') ? result : ''
}

// Do not silently drop a root from a clearly spoken list.
export function dropsValue(text: string, numbers: number[]) {
  const declared = direct.exec(normalize(corrected(text)))?.[1].match(new RegExp(number, 'g'))
  return declared?.some(n => !numbers.includes(Number(n))) ?? false
}
