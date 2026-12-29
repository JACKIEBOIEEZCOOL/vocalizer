import { compareGroups, findRelated } from './assist'
import { batchSize, exampleProblem, topicText } from '../../replies'
import { maxTurns, pendingTurn, type Turn } from '../../dialogue'
import { isLanguage, type Language } from '../../voice-locales'
import { personalReply, translateReply } from './translate'
import { classify, generateLesson, readLesson } from './author'
import { checkAnswer, topicsFor, type Lesson } from '../../lesson'
import { env } from 'cloudflare:workers'
import { processSarvam } from '../sarvam/service'
import { base, grade } from '../../math'

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
const send = (data: unknown = {}, status = 200) => Response.json(data, { headers, status })
const missing = () => send({ error: 'This link is invalid, expired or deleted.' }, 404)
const stale = () => send({ error: 'The list changed. Review the current answers and try again.' }, 409)
class InputError extends Error {}
const field = (v: unknown, limit: number, optional = false) => {
  if (typeof v !== 'string' || v.length > limit || (!optional && !v.trim()))
    throw new InputError('Check the length of each field and try again.')
  return v.trim()
}
function secret(input: unknown) {
  if (typeof input !== 'string' || !/^[a-f0-9]{64}$/.test(input))
    throw new InputError('Open the complete class link.')
  return input
}
async function digest(role: string, token: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(role + ':' + token))
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
}
function wav(value: unknown, seconds: number) {
  if (!value) return null
  const fail = () => {
    throw new InputError('Record a fresh voice note or remove the audio and try again.')
  }
  if (typeof value !== 'string' || value.length > Math.ceil((seconds * 32000 + 44) / 3) * 4)
    return fail()
  let str: string
  try {
    str = atob(value)
  } catch {
    return fail()
  }
  if (str.length < 6444 || str.length > seconds * 32000 + 44 || str.length % 2) return fail()
  const bytes = Uint8Array.from(str, (c) => c.charCodeAt(0))
  const data = new DataView(bytes.buffer)
  const expected = [
    0x46464952,
    str.length - 8,
    0x45564157,
    0x20746d66,
    16,
    65537,
    16000,
    32000,
    1048578,
    0x61746164,
    str.length - 44,
  ]
  if (!expected.every((n, i) => data.getUint32(i * 4, true) === n)) return fail()
  return bytes.buffer
}
type Room = { lesson: string | null; teacher_hash: string; id: string; title: string; invite: string; expires: number }
const fields = `a.id,a.nickname,a.answer,a.explanation,a.audio IS NOT NULL AS recorded,a.extra,a.reply,a.retry,a.result,a.rev,a.created,
 a.preference,a.dialogue,f.variants,f.body,f.lang,f.audio IS NOT NULL AS spoken`
const lessonOf = (room: { lesson: string | null }): Lesson | undefined =>
  room.lesson ? JSON.parse(room.lesson) : undefined
type Diagnosis = { method: string; bucket: string; quote: string; probe?: Turn }
function history(raw: unknown): Turn[] {
  return typeof raw === 'string' ? JSON.parse(raw) : []
}
function present(row: Record<string, unknown>) {
  const dialogue = history(row.dialogue)
  const pending = pendingTurn(dialogue)
  const asking = (row.bucket === 'ask' || row.clarify === 1) && !row.reply
  if (pending && !asking) dialogue.pop()
  return personalReply({
    ...row, dialogue,
    ...('clarify' in row ? { clarify: Number(asking && (!!pending || !row.extra)) } : {}),
  })
}
async function analyse(answer: string, text: string, lesson?: Lesson,
  turns: Turn[] = [], language?: Language): Promise<Diagnosis> {
  const manual = { bucket: 'manual', quote: '', method: 'manual' }
  if (answer === 'In recording' || !text || text.length > 480) return manual
  if (lesson) {
    try { return await classify(lesson, answer, text, turns, language) } catch { return manual }
  }
  const response = await processSarvam(
    new Request('https://internal.invalid/api/sarvam', {
      method: 'POST',
      headers: { 'X-PhirSe': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ answer, text, turns, language }),
    }),
  )
  if (!response.ok) return manual
  const data = (await response.json()) as { label: string; quote: string; probe?: Turn }
  const valid =
    data.label === 'correct' ? grade(answer, 3) === 'yes' : /^(?:x\s*=\s*)?\+?3(?:\.0+)?$/i.test(answer)
  return { bucket: valid ? data.label : 'ask', quote: valid ? data.quote : '', method: 'Sarvam', probe: data.probe }
}
const clearUnused = `DELETE FROM feedback WHERE room=? AND NOT EXISTS(SELECT 1 FROM prepared_replies WHERE reply=feedback.id) AND NOT EXISTS(SELECT 1 FROM submissions WHERE reply=feedback.id)`
const audioResponse = (row: { audio: ArrayBuffer } | null) =>
  row?.audio
    ? new Response(new Uint8Array(row.audio), { headers: { ...headers, 'Content-Type': 'audio/wav' } })
    : missing()
const audioSpace = `(SELECT coalesce(sum(length(audio)),0) FROM feedback)+(SELECT coalesce(sum(length(audio)),0) FROM submissions) < 160000000`
export async function POST(request: Request) {
  const h = request.headers
  if (
    h.get('x-phirse') !== '1' ||
    (h.get('sec-fetch-site') && h.get('sec-fetch-site') !== 'same-origin') ||
    h.get('content-type')?.split(';')[0] !== 'application/json'
  )
    return send({ error: 'Use the classroom page.' }, 403)
  if (Number(h.get('content-length')) > 1320000) return send({ error: 'Recording too long.' }, 413)
  try {
    const p = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!p) return missing()
    const op = p.op,
      key = secret(p.key),
      now = Date.now(),
      db = env.DB
    const sql = (query: string, ...values: unknown[]) => db.prepare(query).bind(...values)
    if (op === 'generate') {
      const question = field(p.question, 360)
      try {
        const draft = await generateLesson(question, p.language)
        return draft ? send(draft) : send({ error: 'Generation unavailable. Enter the keys, retry and groups yourself.' }, 429)
      } catch {
        return send({ error: 'Could not build a valid exercise. Check the question or complete it manually.' }, 422)
      }
    }
    if (op === 'create') {
      let lesson: Lesson | undefined
      if (p.lesson != null) {
        try { lesson = readLesson(p.lesson as Lesson) }
        catch { throw new InputError('Check the answer keys, retry and mistake groups.') }
      }
      const hash = await digest('teacher', key)
      await sql('DELETE FROM classrooms WHERE expires<=?', now).run()
      const created = await sql(
        `INSERT OR IGNORE INTO classrooms(id,teacher_hash,invite,title,expires,lesson)
 SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM classrooms)<250`,
        crypto.randomUUID(),
        hash,
        await digest('invite', crypto.randomUUID()),
        field(p.title, 60),
        now + 7 * 86400000,
        lesson ? JSON.stringify(lesson) : null,
      ).run()
      if (
        !created.meta.changes &&
        !(await sql('SELECT id FROM classrooms WHERE teacher_hash=?', hash).first())
      )
        return send({ error: 'The demo is full. Please try again later.' }, 429)
      return send()
    }
    if (op === 'info' || op === 'submit' || op === 'diagnose') {
      const room = await sql(
        'SELECT id,title,expires,teacher_hash,lesson FROM classrooms WHERE invite=? AND expires>?',
        key,
        now,
      ).first<Room>()
      if (!room) return missing()
      const lesson = lessonOf(room)
      if (op === 'info') return send({
        title: room.title, expires: room.expires, question: lesson?.question, language: lesson?.language,
      })
      const hash = await digest('student', secret(p.ticket))
      if (await sql('SELECT id FROM submissions WHERE room=? AND student_hash=?', room.id, hash).first())
        return send()
      const answer = field(p.answer, 50),
        explanation = field(p.explanation, 480, true)
      const language = isLanguage(p.preference) ? p.preference : undefined
      const proofKey = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(room.teacher_hash),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign', 'verify'],
      )
      const evidence = (payload: string) =>
        new TextEncoder().encode(JSON.stringify([room.id, hash, answer, explanation, payload]))
      if (op === 'diagnose') {
        if (p.consent !== true) throw new InputError('Allow processing before using voice analysis.')
        const result = await analyse(answer, explanation, lesson, [], language)
        const payload = JSON.stringify(result)
        const tag = await crypto.subtle.sign('HMAC', proofKey, evidence(payload))
        return send({ ...result, proof: btoa(String.fromCharCode(...new Uint8Array(tag))) + payload })
      }
      const nickname = field(p.nickname, 32),
        audio = wav(p.audio, 20)
      if (!explanation && !audio) throw new InputError('Type your steps or attach a voice note.')
      let diagnosis: Diagnosis = { bucket: 'manual', quote: '', method: 'manual' }
      if (p.consent === true) {
        if (typeof p.proof === 'string' && p.proof) {
          const payload = p.proof.slice(44)
          let ok = false
          try {
            ok = await crypto.subtle.verify(
              'HMAC',
              proofKey,
              Uint8Array.from(atob(p.proof.slice(0, 44)), (c) => c.charCodeAt(0)),
              evidence(payload),
            )
          } catch {}
          if (!ok) throw new InputError('Your answer changed. Please confirm your new steps.')
          diagnosis = JSON.parse(payload)
        } else diagnosis = await analyse(answer, explanation, lesson, [], language)
      }
      const { quote, method, probe } = diagnosis
      const bucket = diagnosis.bucket === 'ask' && !probe ? 'manual' : diagnosis.bucket
      // Only a server-verified prediction for a recorded turn can match a teacher-approved reply.
      const match = audio && p.proof && p.confirmed === true && method === 'Sarvam' ? bucket : ''
      const created = await sql(
        `INSERT OR IGNORE INTO submissions(id,room,student_hash,nickname,answer,explanation,audio,bucket,quote,method,created,preference,dialogue,review,reply)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,(SELECT reply FROM prepared_replies WHERE room=? AND bucket=?) WHERE (SELECT count(*) FROM submissions WHERE room=?)<60 AND (?=0 OR ${audioSpace}) AND EXISTS(SELECT 1 FROM classrooms WHERE id=?)`,
        crypto.randomUUID(),
        room.id,
        hash,
        nickname,
        answer,
        explanation,
        audio,
        bucket,
        quote,
        method,
        now,
        language ?? null,
        probe && bucket === 'ask' ? JSON.stringify([probe]) : null,
        diagnosis.bucket === 'ask' && method === 'Sarvam' ? (probe ? 'waiting' : 'unclear') : null,
        room.id,
        match,
        room.id,
        audio ? 1 : 0,
        room.id,
      ).run()
      if (
        !created.meta.changes &&
        !(await sql('SELECT id FROM submissions WHERE room=? AND student_hash=?', room.id, hash).first())
      )
        return send(
          { error: 'Class or audio storage full. Try text only or ask for another class.' },
          409,
        )
      return send()
    }
    if (['student', 'clarify', 'retry', 'withdraw', 'listen'].includes(String(op))) {
      const hash = await digest('student', key)
      const owner = await sql(
        `SELECT a.id,a.room,a.reply,a.rev,a.dialogue,a.bucket,a.answer,a.explanation,a.extra,a.method,a.preference,c.title,c.expires,c.lesson FROM submissions a JOIN classrooms c ON a.room=c.id WHERE a.student_hash=? AND c.expires>?`,
        hash,
        now,
      ).first<{
        id: string
        dialogue: string | null
        answer: string
        explanation: string
        extra: string
        method: string
        bucket: string
        preference: Language | null
        room: string
        lesson: string | null
        reply: string | null
        rev: number
        title: string
        expires: number
      }>()
      if (!owner) return missing()
      const lesson = lessonOf(owner)
      if (op === 'student') {
        const item = await sql(
          `SELECT ${fields},a.bucket='ask' AND a.reply IS NULL AS clarify,a.method FROM submissions a LEFT JOIN feedback f ON a.reply=f.id WHERE a.id=?`,
          owner.id,
        ).first()
        return item ? send({
          title: owner.title, expires: owner.expires, item: present(item), question: lesson?.question,
          language: lesson?.language, retryQuestion: owner.reply ? lesson?.retry : undefined,
        }) : missing()
      }
      if (op === 'listen') {
        return audioResponse(
          await sql(
            p.kind === 'reply'
              ? 'SELECT f.audio FROM feedback f JOIN submissions a ON a.reply=f.id WHERE a.id=? AND f.id=?'
              : 'SELECT audio FROM submissions WHERE id=? AND id=?',
            owner.id,
            field(p.id, 36),
          ).first<{ audio: ArrayBuffer }>(),
        )
      }
      if (op === 'withdraw') {
        await db.batch([
          sql('DELETE FROM submissions WHERE id=?', owner.id),
          sql(clearUnused, owner.room),
        ])
        return send()
      }
      if (p.rev !== owner.rev) return stale()
      if (op === 'clarify') {
        const dialogue = history(owner.dialogue)
        const pending = pendingTurn(dialogue)
        if (owner.reply || owner.bucket !== 'ask' || (!pending && owner.extra)) return stale()
        const detail = field(p.detail, 480)
        let review: string | null = null
        let next: Diagnosis = { method: 'manual', bucket: 'manual', quote: '' }
        if (pending) {
          pending.reply = detail
          // Only a server-generated question and a consented answer may use the model.
          if (owner.method === 'Sarvam' && p.consent === true) {
            next = await analyse(owner.answer, owner.explanation, lesson, dialogue,
              isLanguage(p.language) ? p.language : owner.preference ?? pending.language)
            if (next.bucket === 'ask' && next.probe) {
              review = 'waiting'
              dialogue.push(next.probe)
            } else if (next.bucket === 'ask') {
              review = dialogue.length >= maxTurns ? 'limit' : 'unclear'
              next = { method: 'manual', bucket: 'manual', quote: '' }
            }
          }
        }
        // A teacher move or reply during inference wins. Never route prepared audio here.
        const change = await sql(
          "UPDATE submissions SET extra=?,dialogue=?,bucket=?,method=?,quote=?,review=?,rev=rev+1 WHERE id=? AND rev=? AND bucket='ask' AND reply IS NULL",
          detail, dialogue.length ? JSON.stringify(dialogue) : null, next.bucket, next.method,
          next.quote, review, owner.id, owner.rev,
        ).run()
        return change.meta.changes ? send() : stale()
      }
      const retry = field(p.retry, 50),
        result = lesson ? checkAnswer(retry, lesson.retryAnswer) : grade(retry, 7)
      if (result === 'format') throw new InputError(lesson ? 'Use numbers or fractions. Separate multiple answers with commas.' : 'Use numbers separated by commas.')
      const change = await sql(
        'UPDATE submissions SET retry=?,result=?,rev=rev+1 WHERE id=? AND rev=? AND reply IS NOT NULL AND retry IS NULL',
        retry,
        result,
        owner.id,
        owner.rev,
      ).run()
      return change.meta.changes ? send() : stale()
    }
    const room = await sql(
      'SELECT * FROM classrooms WHERE teacher_hash=? AND expires>?',
      await digest('teacher', key),
      now,
    ).first<Room>()
    if (!room) return missing()
    const lesson = lessonOf(room)
    if (op === 'translate') {
      const input = field(p.body, 1000)
      if (!isLanguage(p.from) || !isLanguage(p.to) || p.from === p.to)
        throw new InputError('Choose two different supported languages.')
      try {
        const translation = await translateReply(input, p.from, p.to)
        return translation ? send({ translation }) : send({ error: 'Translation unavailable.' }, 429)
      } catch {
        return send({ error: 'Translation could not be verified.' }, 422)
      }
    }
    if (op === 'teacher') {
      const { results } = await sql(
        `SELECT ${fields},a.quote,a.bucket,a.method,a.review,EXISTS(SELECT 1 FROM prepared_replies p WHERE p.reply=a.reply) AS instant FROM submissions a LEFT JOIN feedback f ON a.reply=f.id WHERE a.room=? ORDER BY a.created ASC`,
        room.id,
      ).all()
      const prepared = await sql(
        'SELECT f.id,p.bucket,f.lang FROM prepared_replies p JOIN feedback f ON f.id=p.reply WHERE p.room=?',
        room.id,
      ).all()
      return send({
        title: room.title,
        invite: room.invite,
        expires: room.expires,
        lesson,
        items: results.map(present),
        prepared: prepared.results,
      })
    }
    if (op === 'recording') {
      return audioResponse(
        await sql(
          p.kind === 'reply'
            ? 'SELECT audio FROM feedback WHERE room=? AND id=?'
            : 'SELECT audio FROM submissions WHERE room=? AND id=?',
          room.id,
          field(p.id, 36),
        ).first<{ audio: ArrayBuffer }>(),
      )
    }
    if (op === 'delete') {
      await sql('DELETE FROM classrooms WHERE id=?', room.id).run()
      return send()
    }
    const bucket = field(p.bucket, 48)
    const topics = lesson ? topicsFor(lesson) : base
    if (!topics.some((b) => b.id === bucket) && bucket !== 'manual' && !/^custom:.{1,40}$/u.test(bucket))
      throw new InputError('Choose or name a group.')
    if (op === 'related') {
      const topic = topics.find(g => g.id === bucket)
      if (!topic || ['ask','correct'].includes(bucket) || !Array.isArray(p.topics) ||
          !p.topics.length || p.topics.length > batchSize) throw new InputError('Choose a mistake group and saved replies.')
      const saved = p.topics.map(v => field(v, 750))
      try {
        const question = lesson?.question ?? exampleProblem
        const siblings = topics.filter(g => ![bucket,'ask','correct'].includes(g.id))
          .map(g => topicText({ ...g, question }))
        const indices = await findRelated({ ...topic, question }, saved, siblings)
        return indices ? send({ indices }) : send({error:'Search unavailable.'}, 429)
      } catch { return send({error:'Search unavailable.'}, 502) }
    }
    if (op === 'compare') {
      // The marker exists only for a consented, unresolved analysis. Never
      // accept reasoning, transcripts or group descriptions from this client.
      const row = await sql(
        "SELECT answer,explanation,dialogue FROM submissions WHERE room=? AND id=? AND rev=? AND bucket=? AND review IN ('unclear','limit','waiting') AND reply IS NULL",
        room.id, field(p.id, 36), Number(p.rev), bucket,
      ).first<{answer:string; explanation:string; dialogue:string|null}>()
      if (!row) return stale()
      try {
        const scores = await compareGroups(lesson, {
          answer: row.answer, explanation: row.explanation, turns: history(row.dialogue),
        })
        return scores ? send({ scores }) : send({error:'Comparison unavailable.'}, 429)
      } catch { return send({error:'Comparison unavailable.'}, 502) }
    }
    if (op === 'prepare') {
      const audio = wav(p.audio, 30)
      if (!audio || !(lesson ? topics.some(g => g.id === bucket && g.id.startsWith('mistake-')) : ['divide', 'reject', 'checked'].includes(bucket)))
        throw new InputError('Record a reply for a supported mistake first.')
      const id = crypto.randomUUID()
      const [added] = await db.batch([
        sql(
          `INSERT INTO feedback(id,room,body,lang,audio) SELECT ?,?,'',?,? WHERE NOT EXISTS(SELECT 1 FROM prepared_replies WHERE room=? AND bucket=?) AND ${audioSpace}`,
          id,
          room.id,
          field(p.lang, 24),
          audio,
          room.id,
          bucket,
        ),
        sql(
          'INSERT INTO prepared_replies(room,bucket,reply) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM feedback WHERE id=?)',
          room.id,
          bucket,
          id,
          id,
        ),
      ])
      if (!added.meta.changes)
        return send({ error: 'A reply already exists for this group or storage is full.' }, 409)
      return send()
    }
    if (op === 'unprepare') {
      const [removed] = await db.batch([
        sql(
          'DELETE FROM prepared_replies WHERE room=? AND bucket=? AND reply=?',
          room.id,
          bucket,
          field(p.id, 36),
        ),
        sql(clearUnused, room.id),
      ])
      return removed.meta.changes ? send() : stale()
    }
    if (op === 'move') {
      const move = await sql(
        'UPDATE submissions SET bucket=?,review=NULL,rev=rev+1 WHERE room=? AND id=? AND rev=?',
        bucket,
        room.id,
        field(p.id, 36),
        Number(p.rev),
      ).run()
      return move.meta.changes ? send() : stale()
    }
    if (op === 'send') {
      const list = p.recipients
      if (
        !Array.isArray(list) ||
        !list.length ||
        list.length > 60 ||
        list.some(
          (r) => !r || typeof r.id !== 'string' || r.id.length !== 36 || !Number.isSafeInteger(r.rev),
        ) ||
        new Set(list.map((r) => r.id)).size !== list.length
      )
        throw new InputError('Select each recipient once.')
      const snapshot = JSON.stringify(list.map(({ id, rev }) => ({ id, rev })))
      const body = field(p.body, 1000, true),
        audio = wav(p.audio, 30),
        lang = field(p.lang, 24)
      if (!body && !audio) throw new InputError('Write or record your feedback.')
      let variants = null
      if (p.variants != null) {
        if (typeof p.variants !== 'object' || Array.isArray(p.variants))
          throw new InputError('Check the written replies.')
        const entries = Object.entries(p.variants).map(([code, text]) => {
          if (!body || !isLanguage(code)) throw new InputError('Check the reply language.')
          return [code, field(text, 1000)]
        })
        if (entries.length) variants = JSON.stringify(Object.fromEntries(entries))
      }
      const id = crypto.randomUUID()
      // D1 batches run in a transaction. A stale student revision prevents the entire send.
      const [insert, update] = await db.batch([
        sql(
          `INSERT INTO feedback(id,room,body,lang,audio,variants) SELECT ?,?,?,?,?,?
 WHERE (SELECT count(*) FROM submissions a JOIN json_each(?) j ON a.id=json_extract(j.value,'$.id') AND a.rev=json_extract(j.value,'$.rev')
 WHERE a.room=? AND a.bucket=? AND (a.review IS NULL OR a.review='waiting'))=? AND (?=0 OR ${audioSpace})`,
          id,
          room.id,
          body,
          lang,
          audio,
          variants,
          snapshot,
          room.id,
          bucket,
          list.length,
          audio ? 1 : 0,
        ),
        sql(
          `UPDATE submissions SET reply=?,retry=NULL,result=NULL,review=NULL,rev=rev+1 WHERE room=? AND id IN (SELECT json_extract(value,'$.id') FROM json_each(?)) AND EXISTS(SELECT 1 FROM feedback WHERE id=?)`,
          id,
          room.id,
          snapshot,
          id,
        ),
        sql(clearUnused, room.id),
      ])
      if (!insert.meta.changes && audio && !(await sql('SELECT 1 WHERE ' + audioSpace).first()))
        return send({ error: 'Audio storage is full. Send text instead.' }, 409)
      return update.meta.changes === list.length ? send({ count: list.length }) : stale()
    }
    return missing()
  } catch (error) {
    if (error instanceof InputError) return send({ error: error.message }, 400)
    return send({ error: 'Could not reach the classroom. Try again in a moment.' }, 503)
  }
}
