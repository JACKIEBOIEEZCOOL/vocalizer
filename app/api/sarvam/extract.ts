import { languageOf, languages } from '../../voice-locales'
import { numberChoices, numberRequest, readSelection } from './numbers'
import { confirmation, corrected, quotedAnswer, heardNumbers, withheld, dropsValue } from '../../class/voice'
import { reserveCall } from './limit'
import { extractionRequest } from './extraction-request'

export async function extractAnswer(headers: Headers, transcript: string, key: string) {
  const turn = headers.get('x-phirse-turn')
  const correction = turn === 'confirm'
  const words = languages[languageOf(headers.get('x-phirse-language'))]
  const statement = correction ? corrected(transcript, words) : transcript
  if (correction) {
    if (confirmation(transcript, words) !== 'no' || !statement) return ''
  } else if (turn !== 'explain' && turn !== 'retry') return ''
  if (transcript.length > 480 || withheld(statement)) return ''
  const options = numberChoices(statement)
  if (!options.length && /\p{Nd}/u.test(statement)) return ''
  // Keep the quote path for number words or a mix of words and digits.
  const heard = heardNumbers(statement)
  const constrained = options.length > 0 && heard.every(n => options.includes(String(Number(n))))
  const prior = correction ? headers.get('x-phirse-previous') ?? '' : ''
  const previous = prior.length <= 50 && /^-?\d+(?:\.\d+)?(?:, -?\d+(?:\.\d+)?){0,4}$/.test(prior)
    ? prior : ''
  // If extraction fails, keep the transcript available for manual review.
  try {
    if (!(await reserveCall())) return ''
    const response = await fetch('https://api.sarvam.ai/v2/chat/completions', {
      method: 'POST',
      headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify(constrained
        ? numberRequest(statement, options)
        : extractionRequest(transcript, previous, !heard.length)),
    })
    if (!response.ok) return ''
    const data: any = await response.json()
    const quote = data?.choices?.[0]?.message?.content
    if (typeof quote !== 'string') return ''
    if (!constrained) return quotedAnswer(transcript, quote.trim(), previous)
    const selected = readSelection(quote, options)
    return selected && !dropsValue(statement, selected.split(', ').map(Number)) ? selected : ''
  } catch {
    return ''
  }
}
