import { env } from 'cloudflare:workers'
import { reserveCall } from '../sarvam/limit'
import { isLanguage, type Language } from '../../voice-locales'

// Conservative check for changed digits, variables and notation. A teacher still
// needs to verify the meaning, including negations and numbers written in words.
function notation(text: string) {
  return JSON.stringify(text.match(/\p{N}+(?:[.,]\p{N}+)*|(?<![a-zA-Z])[b-hj-zB-HJ-Z](?![a-zA-Z])|[\p{Sm}×÷%°^/()*−-]/gu) ?? [])
}

export async function translateReply(input: string, from: Language, to: Language) {
  if (!env.SARVAM_API_KEY || !(await reserveCall())) return null
  const response = await fetch('https://api.sarvam.ai/translate', {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000),
    headers: { 'api-subscription-key': env.SARVAM_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'sarvam-translate:v1', input,
      source_language_code: from + '-IN', target_language_code: to + '-IN',
      numerals_format: 'international',
    }),
  })
  if (!response.ok) throw new Error('Translation unavailable')
  const { translated_text } = await response.json() as { translated_text?: unknown }
  const output = typeof translated_text === 'string' ? translated_text.trim() : ''
  if (!output || output.length > 1000 || output === input || notation(input) !== notation(output))
    throw new Error('Check translation')
  return output
}

// The same feedback row and original audio are shared across recipients.
// Only expose the variant chosen by the current student's submission.
export function personalReply({ variants, ...item }: Record<string, unknown>) {
  if (typeof variants === 'string' && isLanguage(item.preference)) {
    const translation = JSON.parse(variants)[item.preference]
    if (translation) return { ...item, translation }
  }
  return item
}
