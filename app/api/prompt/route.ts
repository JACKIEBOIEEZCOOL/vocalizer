import { env } from 'cloudflare:workers'
import { narration, type PromptName } from '../../narration'
import { languageOf, promptText } from '../../languages'
import { reserveCall } from '../sarvam/limit'
const fail = () => new Response(null, { status: 503 })
const audio = (bytes: Uint8Array<ArrayBuffer>) =>
  new Response(bytes, {
    headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'private,max-age=86400' },
  })
export async function POST(request: Request) {
  const h = request.headers
  if (
    h.get('x-phirse') !== '1' ||
    (h.get('sec-fetch-site') && h.get('sec-fetch-site') !== 'same-origin') ||
    Number(h.get('content-length')) > 100
  )
    return new Response(null, { status: 403 })
  const name = (await request.text()) as PromptName
  if (!Object.hasOwn(narration, name)) return new Response(null, { status: 404 })
  const code = languageOf(h.get('x-phirse-language'))
  const phrase = promptText(code, name)
  const cacheKey = code === 'hi' ? phrase : code + ':' + phrase
  try {
    const stored = await env.DB.prepare('SELECT wav FROM classroom_prompts WHERE name=?')
      .bind(cacheKey)
      .first<{ wav: ArrayBuffer }>()
    if (stored?.wav) return audio(new Uint8Array(stored.wav))
    if (!env.SARVAM_API_KEY) return fail()
    const now = Date.now()
    const write = await env.DB.prepare(
      'INSERT INTO classroom_prompts(name,reserved) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET reserved=excluded.reserved WHERE classroom_prompts.wav IS NULL AND classroom_prompts.reserved<?',
    )
      .bind(cacheKey, now, now - 120000)
      .run()
    if (!write.meta.changes || !(await reserveCall())) return fail()
    const res = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
      headers: { 'api-subscription-key': env.SARVAM_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: phrase,
        language_code: code + '-IN',
        model: 'bulbul:v3',
        speaker: 'ritu',
        output_audio_codec: 'wav',
      }),
    })
    if (!res.ok) return fail()
    const data = (await res.json()) as { audios: string[] }
    const bytes = Uint8Array.from(atob(data.audios[0]), (c) => c.charCodeAt(0))
    if (bytes.length > 1300000 || bytes.length < 44) return fail()
    await env.DB.prepare('UPDATE classroom_prompts SET wav=? WHERE name=?')
      .bind(bytes.buffer, cacheKey)
      .run()
    return audio(bytes)
  } catch {
    return fail()
  }
}
