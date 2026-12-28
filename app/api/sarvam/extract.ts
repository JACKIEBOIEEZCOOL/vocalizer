import { confirmation, corrected, quotedAnswer, heardNumbers } from '../../class/voice'
import { reserveCall } from './limit'
import { extractionRequest } from './extraction-request'

export async function extractAnswer(headers: Headers, transcript: string, key: string) {
  const turn = headers.get('x-phirse-turn')
  const correction = turn === 'confirm'
  if (correction) {
    if (confirmation(transcript) !== 'no' || !corrected(transcript)) return ''
  } else if (turn !== 'explain' && turn !== 'retry') return ''
  if (transcript.length > 480) return ''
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
      body: JSON.stringify(extractionRequest(transcript, previous, !heardNumbers(transcript).length)),
    })
    if (!response.ok) return ''
    const data: any = await response.json()
    const quote = data?.choices?.[0]?.message?.content
    return typeof quote === 'string' ? quotedAnswer(transcript, quote.trim(), previous) : ''
  } catch {
    return ''
  }
}
