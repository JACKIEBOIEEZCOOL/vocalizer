import { readHistory, readProbe } from './probe'
import type { Turn } from '../../dialogue'
import { isLanguage, type Language } from '../../voice-locales'
import { languageOf } from '../../voice-locales'
import { readReason, reasonRequest, exampleQuestion } from './reason'
import { extractAnswer } from './extract'
import { reserveCall } from './limit'
import { shouldClarify } from '../../evidence'
import { env } from 'cloudflare:workers'

const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
const denied = (error: string, status = 400) => reply({ error }, status)
export async function processSarvam(request: Request) {
  if (
    request.headers.get('x-phirse') !== '1' ||
    (request.headers.get('sec-fetch-site') && request.headers.get('sec-fetch-site') !== 'same-origin')
  )
    return denied('Open the classroom to try this.', 403)
  if (!env.SARVAM_API_KEY || !env.DB)
    return denied('Live analysis is unavailable. You can still submit for teacher review.', 503)
  const kind = request.headers.get('content-type')?.split(';')[0],
    speech = kind === 'audio/wav'
  const size = Number(request.headers.get('content-length'))
  if ((!speech && kind !== 'application/json') || size > (speech ? 640044 : 16000))
    return denied(
      'Keep your recording within 20 seconds and your explanation within 480 characters.',
      413,
    )
  const failed = () =>
    denied(
      speech
        ? 'Transcription failed. Retry or type your explanation.'
        : 'Analysis failed. Retry or submit for teacher review.',
      502,
    )
  try {
    let body: BodyInit,
      input = '',
      answer = '',
      turns: Turn[] = [],
      language: Language | undefined,
      headers: Record<string, string> = { 'api-subscription-key': env.SARVAM_API_KEY }
    if (speech) {
      const data = await request.arrayBuffer()
      if (data.byteLength < 6444 || data.byteLength > 640044)
        return denied('Please record between 1 and 20 seconds.')
      const view = new DataView(data)
      const read = (i: number) => view.getUint32(i, true)
      if (
        view.getUint32(0) !== 0x52494646 ||
        view.getUint32(8) !== 0x57415645 ||
        view.getUint32(12) !== 0x666d7420 ||
        read(16) !== 16 ||
        read(20) !== 65537 ||
        read(24) !== 16000 ||
        read(28) !== 32000 ||
        read(32) !== 1048578 ||
        view.getUint32(36) !== 0x64617461 ||
        read(40) !== data.byteLength - 44 ||
        read(4) !== data.byteLength - 8
      )
        return denied('Please record a fresh voice note.')
      const form = new FormData()
      form.append('file', new Blob([data], { type: 'audio/wav' }), 'answer.wav')
      form.append('model', 'saaras:v4')
      const code = languageOf(request.headers.get('x-phirse-language'))
      form.append('mode', 'codemix')
      // A short standalone "haan" is too little context for language detection.
      // Keep the long, mixed-language reasoning turn in codemix with automatic detection.
      const confirmation = request.headers.get('x-phirse-turn') === 'confirm'
      const auto = code === 'hi' && !(confirmation && data.byteLength <= 160044)
      form.append('language_code', auto ? 'unknown' : code + '-IN')
      form.append('timestamp_granularity', 'word')
      body = form
    } else {
      const raw = await request.text()
      if (raw.length > 6000) return denied('Shorten your explanation first.')
      const data = JSON.parse(raw)
      input = typeof data?.text === 'string' ? data.text.trim() : ''
      if (!input || input.length > 480 || typeof data?.answer !== 'string' || data.answer.length > 50)
        return denied('Add an answer and up to 480 characters of reasoning.')
      headers['Content-Type'] = 'application/json'
      const history = readHistory(data.turns)
      if (!history) return denied('Check your explanation.')
      turns = history
      answer = data.answer
      language = isLanguage(data.language) ? data.language : undefined
      body = JSON.stringify(reasonRequest(answer, input, turns, language))
    }
    const limit = await reserveCall()
    if (!limit)
      return denied('Live demo limit reached. Type your explanation and submit for teacher review.', 429)
    const url = 'https://api.sarvam.ai/' + (speech ? 'speech-to-text' : 'v2/chat/completions')
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(25000),
    })
    if (!response.ok) return failed()
    const payload: any = await response.json()
    if (speech) {
      if (typeof payload.transcript !== 'string' || !payload.transcript.trim()) return failed()
      const words = Array.isArray(payload.words)
        ? payload.words.slice(0, 250).map((w: any) => ({ text: w?.text, start: w?.start, end: w?.end }))
        : undefined
      const text = payload.transcript.trim()
      const answer = await extractAnswer(request.headers, text, env.SARVAM_API_KEY)
      return reply({ text, words, answer })
    }
    const raw = JSON.parse(payload.choices[0].message.content)
    const latest = turns.at(-1)?.reply ?? input
    const res = readReason(latest, raw)
    if (shouldClarify(latest, res.label)) return reply({ label: 'ask', quote: '', check: 'uncertain' })
    if (res.label !== 'ask') return reply(res)
    return reply({ ...res, probe: readProbe(raw, exampleQuestion, answer, input, turns, language) })
  } catch {
    return failed()
  }
}
