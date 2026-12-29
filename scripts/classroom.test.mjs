// Run against a local preview with the D1 migrations applied. No provider calls.
// node scripts/classroom.test.mjs [http://127.0.0.1:8871]
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'

const endpoint = new URL('/api/classroom', process.argv[2] || 'http://127.0.0.1:8871')
assert.ok(
  endpoint.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname),
  'These disposable classroom tests only run on a local preview.',
)

const key = () => randomBytes(32).toString('hex')
const pick = ({ id, rev }) => ({ id, rev })
const answer = { nickname: 'Asha', answer: '3', explanation: 'I got three.', consent: false }
const feedback = { bucket: 'manual', body: 'Try factoring.', lang: 'English' }

// Use the same mono 16 kHz PCM format as the browser. Check every byte after download.
function wav(seconds) {
  const bytes = 32000 * seconds
  const file = Buffer.alloc(44 + bytes)
  const header = [
    0x46464952,
    36 + bytes,
    0x45564157,
    0x20746d66,
    16,
    65537,
    16000,
    32000,
    1048578,
    0x61746164,
    bytes,
  ]
  header.forEach((n, i) => file.writeUInt32LE(n, i * 4))
  for (let i = 44; i < file.length; i++) file[i] = i % 256
  return file
}

async function call(op, token, fields = {}, expect = 200) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'X-PhirSe': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, key: token, ...fields }),
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  })
  // Never print keys, response bodies, or submitted audio, even on failures.
  assert.equal(res.headers.get('cache-control'), 'no-store', op)
  if (Array.isArray(expect)) {
    assert.ok(expect.includes(res.status), op + ' returned HTTP ' + res.status)
    await res.body.cancel()
    return res.status
  }
  assert.equal(res.status, expect, op + ' returned HTTP ' + res.status)
  if (expect === 200 && (op === 'recording' || op === 'listen')) {
    assert.equal(res.headers.get('content-type'), 'audio/wav')
    return Buffer.from(await res.arrayBuffer())
  }
  return res.json()
}

async function room(t, lesson) {
  const teacher = key()
  const title = 'Local classroom regression'
  await call('create', teacher, { title, lesson })
  let open = true
  async function close() {
    if (!open) return
    await call('delete', teacher)
    open = false
  }
  t.after(close)
  const { invite } = await call('teacher', teacher)
  assert.ok(/^[a-f0-9]{64}$/.test(invite) && teacher !== invite)
  async function submit(fields = {}) {
    const ticket = key()
    await call('submit', invite, { ...answer, ...fields, ticket })
    return ticket
  }
  return { teacher, invite, submit, close, title }
}

const read = async (ticket) => (await call('student', ticket)).item

test('Invitation, private teacher view and two identical nicknames are isolated', async (t) => {
  const { teacher, invite, submit, title } = await room(t)
  const info = await call('info', invite)
  assert.deepEqual(Object.keys(info).sort(), ['expires', 'title'])
  assert.equal(info.title, title)
  assert.ok(Math.abs(info.expires - Date.now() - 7 * 86400000) < 300000, 'Seven-day lifetime')
  await call('create', teacher, { title })
  const a = await submit()
  const b = await submit({ explanation: 'I divided by x.' })
  await call('submit', invite, { ...answer, ticket: a })
  const roster = await call('teacher', teacher)
  assert.ok(roster.invite === invite, 'Repeated creation must retain the invitation')
  assert.equal(roster.items.length, 2, 'Repeated submission must not add a third student')
  assert.ok(
    roster.items.every((s) => s.nickname === 'Asha' && s.method === 'manual' && s.bucket === 'manual'),
  )
  const one = await call('student', a)
  const two = await read(b)
  assert.notEqual(one.item.id, two.id)
  assert.equal(one.item.explanation, answer.explanation)
  assert.equal(two.explanation, 'I divided by x.')
  assert.ok(!('items' in one || 'invite' in one || 'bucket' in one.item))
  assert.ok(!JSON.stringify(one).includes(two.id))
  for (const secret of [teacher, a, b]) {
    assert.ok(!JSON.stringify(roster).includes(secret) && !JSON.stringify(one).includes(secret))
  }
  await call('teacher', invite, {}, 404)
  await call('teacher', a, {}, 404)
  await call('student', invite, {}, 404)
  await call('delete', b, {}, 404)
  await call('retry', a, { rev: one.item.rev, retry: '0,7' }, 409)
})

test('Clarification changes the revision, preventing partial or duplicate group delivery', async (t) => {
  const { teacher, submit } = await room(t)
  const a = await submit()
  const b = await submit()
  const initial = pick(await read(a))
  const old = pick(await read(b))
  await call('move', teacher, { ...old, bucket: 'ask' })
  const question = await read(b)
  assert.equal(question.clarify, 1)
  const detail = 'I checked only one value.'
  await call('clarify', b, { rev: question.rev, detail })
  const updated = await read(b)
  assert.equal(updated.extra, detail)
  assert.equal(updated.clarify, 0)
  await call('clarify', b, { rev: updated.rev, detail }, 409)
  await call('send', teacher, { ...feedback, recipients: [initial, old] }, 409)
  await call('send', teacher, { ...feedback, recipients: [initial, initial] }, 400)
  for (const ticket of [a, b]) assert.equal((await read(ticket)).reply, null)
  const group = { ...feedback, recipients: [initial, pick(updated)] }
  const outcomes = await Promise.all([1, 2].map(() => call('send', teacher, group, [200, 409])))
  assert.deepEqual(outcomes.sort(), [200, 409])
  const delivered = await read(a)
  assert.equal(delivered.body, feedback.body)
  assert.equal(delivered.reply, (await read(b)).reply)
  await call('withdraw', a)
  assert.equal((await read(b)).body, feedback.body, 'Deleting one answer must retain the shared reply')
})

test('A new arrival is excluded and another room cannot be included in an approved group', async (t) => {
  const { teacher, submit } = await room(t)
  const other = await room(t)
  const a = await submit()
  const approved = pick(await read(a))
  const late = await submit()
  const distant = await other.submit()
  const wrongRoom = pick(await read(distant))
  await call('send', teacher, { ...feedback, recipients: [approved, wrongRoom] }, 409)
  assert.equal((await read(a)).reply, null)
  const result = await call('send', teacher, { ...feedback, recipients: [approved] })
  assert.equal(result.count, 1)
  assert.equal((await read(a)).body, feedback.body)
  for (const ticket of [late, distant]) assert.equal((await read(ticket)).reply, null)
})

test('Full-length student and teacher WAV files round-trip only to intended listeners', async (t) => {
  const { teacher, invite, submit } = await room(t)
  const other = await room(t)
  const voice = wav(20)
  const clip = wav(30)
  await call('submit', invite, { ...answer, ticket: key(), audio: 'invalid' }, 400)
  const a = await submit({ explanation: '', audio: voice.toString('base64') })
  const b = await submit()
  const student = await read(a)
  assert.equal(student.recorded, 1)
  const recording = { id: student.id, kind: 'student' }
  assert.ok(
    voice.equals(await call('recording', teacher, recording)),
    'Teacher gets original student WAV',
  )
  assert.ok(voice.equals(await call('listen', a, recording)), 'Student gets their own WAV')
  await call('recording', other.teacher, recording, 404)
  await call('listen', b, recording, 404)
  const sent = await call('send', teacher, {
    ...feedback,
    body: '',
    audio: clip.toString('base64'),
    recipients: [pick(student)],
  })
  assert.equal(sent.count, 1)
  const received = await read(a)
  assert.equal(received.spoken, 1)
  assert.equal((await read(b)).reply, null)
  const reply = { id: received.reply, kind: 'reply' }
  assert.ok(clip.equals(await call('listen', a, reply)), 'Student gets original teacher WAV')
  assert.ok(clip.equals(await call('recording', teacher, reply)), 'Teacher can replay their WAV')
  await call('listen', b, reply, 404)
  await call('recording', other.teacher, reply, 404)
  await call('withdraw', a)
  await call('student', a, {}, 404)
  await call('recording', teacher, recording, 404)
  await call('recording', teacher, reply, 404)
  assert.equal((await call('teacher', teacher)).items.length, 1)
})

test('A failed retry can get a new explanation without resetting a classmate’s successful retry', async (t) => {
  const { teacher, invite, submit, close } = await room(t)
  const a = await submit()
  const b = await submit()
  const recipients = [pick(await read(a)), pick(await read(b))]
  await call('send', teacher, { ...feedback, recipients })
  const rev = (await read(a)).rev
  await call('retry', a, { rev, retry: 'y = 7, y = 0' })
  await call('retry', a, { rev, retry: '7' }, 409)
  await call('retry', b, { rev: (await read(b)).rev, retry: '7' })
  const correct = await read(a)
  const missing = await read(b)
  assert.equal(correct.result, 'yes')
  assert.equal(missing.result, 'more')
  const bucket = 'custom:Another explanation'
  await call('move', teacher, { ...pick(missing), bucket })
  const followUp = { ...feedback, bucket, body: 'What if y is zero?', recipients: [pick(await read(b))] }
  await call('send', teacher, followUp)
  assert.deepEqual(await read(a), correct)
  const retry = await read(b)
  assert.equal(retry.retry, null)
  assert.equal(retry.body, followUp.body)
  await call('retry', b, { rev: retry.rev, retry: '0 और 7' })
  assert.ok((await call('teacher', teacher)).items.every((s) => s.result === 'yes'))
  await close()
  await call('teacher', teacher, {}, 404)
  await call('info', invite, {}, 404)
  for (const ticket of [a, b]) await call('student', ticket, {}, 404)
})

test('Prepared replies require teacher approval and cannot be assigned by a student', async (t) => {
  const { teacher, invite, submit, close } = await room(t)
  const clip = wav(1)
  const prepare = { bucket: 'divide', lang: 'Hindi', audio: clip.toString('base64') }
  await call('prepare', invite, prepare, 404)
  await call('prepare', teacher, { ...prepare, audio: null }, 400)
  await call('prepare', teacher, { ...prepare, bucket: 'ask' }, 400)
  await call('prepare', teacher, prepare)
  await call('prepare', teacher, prepare, 409)
  const { prepared } = await call('teacher', teacher)
  assert.equal(prepared.length, 1)
  const [{ id, bucket, lang }] = prepared
  assert.equal(bucket, prepare.bucket)
  assert.equal(lang, prepare.lang)
  assert.ok(clip.equals(await call('recording', teacher, { kind: 'reply', id })))
  // Claiming a bucket without a verified diagnosis must not deliver a pre-approved clip.
  const claim = {
    bucket,
    reply: id,
    audio: prepare.audio,
    confirmed: true,
    explanation: 'I divided by x.',
  }
  const ticket = await submit(claim)
  assert.equal((await read(ticket)).reply, null)
  await call('listen', ticket, { kind: 'reply', id }, 404)
  await call('unprepare', ticket, { bucket, id }, 404)
  const unverified = key()
  await call(
    'submit',
    invite,
    { ...answer, ...claim, ticket: unverified, consent: true, proof: 'invalid' },
    400,
  )
  await call('student', unverified, {}, 404)
  // An ordinary send and withdrawal trigger cleanup. The prepared clip must survive both.
  await call('send', teacher, { ...feedback, recipients: [pick(await read(ticket))] })
  await call('withdraw', ticket)
  assert.ok(clip.equals(await call('recording', teacher, { kind: 'reply', id })))
  await call('unprepare', teacher, { bucket, id })
  assert.equal((await call('teacher', teacher)).prepared.length, 0)
  await call('recording', teacher, { kind: 'reply', id }, 404)
  await call('prepare', teacher, prepare)
  await call('unprepare', teacher, { bucket, id }, 409)
  for (const bucket of ['reject', 'checked']) await call('prepare', teacher, { ...prepare, bucket })
  assert.equal((await call('teacher', teacher)).prepared.length, 3)
  await close()
  await call('teacher', teacher, {}, 404)
})

const fractions = {
  question: '1/4 + 1/4?', answer: '1/2', retry: '1/4 + 2/4?', retryAnswer: '3/4', language: 'en',
  mistakes: [{ title: 'Adds denominators', description: 'Adds the two bottom numbers.', hint: 'How big is each part?' }],
}

test('Each class owns its question, groups and private keys. Feedback unlocks only its retry', async t => {
  const a = await room(t, fractions)
  const percent = {
    question: '20% of 90?', answer: '18', retry: '30% of 50?', retryAnswer: '15', language: 'en',
    mistakes: [
      { title: 'Skipped scaling', description: 'Multiplies by 20.', hint: 'What does percent mean?' },
      { title: 'Divides', description: 'Divides the total by 20.', hint: 'How would you find 1 percent?' },
    ],
  }
  const b = await room(t, percent)
  const info = await call('info', a.invite)
  assert.deepEqual(Object.keys(info).sort(), ['expires','language','question','title'])
  assert.equal(info.question, fractions.question)
  assert.deepEqual((await call('teacher', b.teacher)).lesson, percent)
  const ticket = await a.submit({ answer: '2/8', explanation: 'I added both parts.' })
  const other = await b.submit({ answer: '1800' })
  const initial = await call('student', ticket)
  assert.equal(initial.question, fractions.question)
  assert.equal(initial.retryQuestion, undefined)
  const move = { ...pick(initial.item), bucket: 'mistake-0' }
  await call('move', a.teacher, { ...move, bucket: 'divide' }, 400)
  await call('move', a.teacher, { ...move, bucket: 'mistake-1' }, 400)
  await call('move', a.teacher, move)
  await call('send', a.teacher, { ...feedback, body: fractions.mistakes[0].hint, bucket: move.bucket, recipients:[pick(await read(ticket))] })
  const unlocked = await call('student', ticket)
  for (const response of [initial, unlocked]) {
    for (const hidden of ['retryAnswer', 'lesson', 'mistakes', fractions.answer, fractions.retryAnswer])
      assert.equal(JSON.stringify(response).includes(hidden), false, hidden)
  }
  assert.equal(unlocked.retryQuestion, fractions.retry)
  assert.equal((await call('student', other)).retryQuestion, undefined)
  await call('retry', ticket, { rev: unlocked.item.rev, retry: '1/0' }, 400)
  await call('retry', ticket, { rev: unlocked.item.rev, retry: '०.७५' })
  assert.equal((await read(ticket)).result, 'yes')
  await call('send', b.teacher, { ...feedback, recipients: [pick(await read(other))] })
  const next = await call('student', other)
  assert.equal(next.retryQuestion, percent.retry)
  await call('retry', other, { rev: next.item.rev, retry: '0.75' })
  assert.equal((await read(other)).result, 'wrong')
})

test('Reject invalid exercises at creation even if the client skips review', async () => {
  for (const patch of [{answer: 'x'}, {retry: fractions.question}, {retryAnswer: '.5'}, {mistakes: []},
                       {mistakes: [...fractions.mistakes, ...fractions.mistakes]}]) {
    await call('create', key(), {title: 'Invalid', lesson: {...fractions, ...patch}}, 400)
  }
})

test('Only the teacher can translate. One atomic send delivers just the chosen version and original audio', async t => {
  const { teacher, invite, submit } = await room(t)
  const request = { body: feedback.body, from: 'en', to: 'te' }
  const codes = 'hi en te ta kn ml bn mr gu pa od invalid'.split(' ')
  const tickets = []
  for (const preference of codes) tickets.push(await submit({ preference }))
  for (const key of [invite, tickets[0]]) await call('translate', key, request, 404)
  for (const to of ['en','bad','constructor','__proto__']) await call('translate', teacher, { ...request, to }, 400)
  const { items } = await call('teacher', teacher)
  const variants = Object.fromEntries(codes.filter(c => !['en','invalid'].includes(c)).map(c => [c, 'Hint ' + c]))
  const audio = wav(1)
  const message = { ...feedback, audio: audio.toString('base64'), recipients: items.map(pick), variants }
  await call('send', teacher, { ...message, variants: { hi: ' ' } }, 400)
  await call('send', teacher, { ...message, variants: { other: 'test' } }, 400)
  await call('send', teacher, { ...message, recipients: items.map((s,i) => ({id:s.id,rev:s.rev + Number(i === 3)})) }, 409)
  assert.ok((await call('teacher',teacher)).items.every(s => !s.reply))
  await call('send',teacher,message)
  const roster = (await call('teacher',teacher)).items
  for (const [i, ticket] of tickets.entries()) {
    const s = await read(ticket)
    assert.equal(s.preference, codes[i] === 'invalid' ? null : codes[i])
    assert.equal(s.translation, variants[codes[i]])
    assert.equal(s.body, feedback.body)
    assert.ok(!('variants' in s))
    assert.equal(roster.find(row => row.id === s.id).translation, s.translation)
    assert.deepEqual(await call('listen',ticket,{kind:'reply',id:s.reply}), audio)
  }
  await call('send',teacher,{...feedback, recipients: roster.map(pick)})
  assert.equal((await read(tickets[0])).translation, undefined)
})
