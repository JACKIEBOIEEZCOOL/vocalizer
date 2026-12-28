'use client'
import { useState, useRef, useEffect } from 'react'
import {
  Send,
  CheckCircle2,
  LockKeyhole,
  Trash2,
  Clock3,
  Languages,
  Mic,
  PencilLine,
  AudioLines,
  Keyboard,
} from 'lucide-react'
import { Recorder, type Clip } from '../audio'
import {
  type Access,
  api,
  newKey,
  href,
  CopyLink,
  useClip,
  encode,
  Listen,
  dateLabel,
  Question,
  useTask,
} from './shared'
import { confirmation, corrected, heardNumbers, spokenAnswer } from './voice'
import { playPrompt, stopPrompt } from './prompts'
import styles from './voice.module.css'

type Phase =
  | 'ready'
  | 'edit'
  | 'prompt'
  | 'listen'
  | 'transcribe'
  | 'diagnose'
  | 'readback'
  | 'confirm'
  | 'checking'
  | 'send'
type Diagnosis = {
  bucket: 'manual' | 'divide' | 'reject' | 'checked' | 'correct' | 'ask'
  proof?: string
}
const messages = {
  prompt: 'Listen to the question',
  listen: 'Say your answer and how you got it',
  transcribe: 'Transcribing your explanation…',
  diagnose: 'Checking your steps…',
  readback: 'Did I hear you right?',
  confirm: 'Say “haan” to send or “nahi” to correct it',
  checking: 'Checking your confirmation…',
  send: 'Sending to your teacher…',
  ready: '',
  edit: '',
}
const explanation = {
  divide: 'You got 3 by cancelling x on both sides.',
  reject: 'You found 0 and 3 but only kept 3.',
  checked: 'You checked that 3 works.',
  correct: 'You found both 0 and 3.',
  ask: 'Check the words below before sending.',
  manual: 'Check your recording and transcript before sending.',
}
const micError = 'Microphone unavailable. Type your steps or try recording again.'
// Ephemeral flag for the current tab only. Never persist access tokens.
let announceAfterSend = false
const withdraw = 'Permanently delete your answer, voice note and access to feedback?'
async function transcribe(clip: Clip, confirming = false) {
  const res = await fetch('/api/sarvam', {
    method: 'POST',
    headers: {
      'Content-Type': 'audio/wav',
      'X-PhirSe': '1',
      'X-PhirSe-Turn': confirming ? 'confirm' : 'explain',
    },
    body: clip.blob,
    signal: AbortSignal.timeout(35000),
  })
  const result = (await res.json()) as { text?: string; error?: string }
  if (!res.ok || typeof result.text !== 'string' || !result.text.trim())
    throw new Error(result.error || 'Couldn’t hear that. Try recording again.')
  if (result.text.length > 480) throw new Error('Try a shorter recording or edit your steps.')
  return result.text.trim() as string
}
function alias() {
  const [a, b] = crypto.getRandomValues(new Uint16Array(2))
  return (
    ['Kite', 'Lime', 'Maple', 'Mango', 'Olive', 'River', 'Coral', 'Lotus'][a % 8] +
    ' ' +
    (100 + (b % 900))
  )
}
function Picks({ text, value, write }: { text: string; value: string; write: (s: string) => void }) {
  const choices = heardNumbers(text)
  return choices.length ? (
    <div className={styles.choices}>
      <small>Numbers I heard</small>
      {choices.map((n) => (
        <button
          type="button"
          aria-pressed={value.split(', ').includes(n)}
          className="outline"
          key={n}
          onClick={() => {
            const picked = value.split(', ').filter((i) => choices.includes(i))
            write((picked.includes(n) ? picked.filter((i) => i !== n) : [...picked, n]).join(', '))
          }}
        >
          {n}
        </button>
      ))}
    </div>
  ) : null
}
export function Join({ token, data }: Access) {
  const [nickname, name] = useState(alias),
    [answer, write] = useState(''),
    [steps, explain] = useState(''),
    [consent, allow] = useState(false)
  const [phase, set] = useState<Phase>('ready'),
    [diagnosis, result] = useState<Diagnosis>(),
    [startId, start] = useState(0),
    [err, error] = useState('')
  const { clip, change, recording, lock } = useClip()
  const generation = useRef(0),
    ticket = useRef(''),
    sending = useRef(false),
    repeats = useRef(0),
    auto = useRef(false)
  const active = phase !== 'ready' && phase !== 'edit'
  const editing = phase === 'edit'
  function leave(message = '') {
    if (sending.current) return
    generation.current++
    auto.current = false
    stopPrompt()
    set('edit')
    error(message)
    lock(false)
  }
  useEffect(() => {
    function hide() {
      if (document.hidden && auto.current) leave('Paused. Check your work before sending.')
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      generation.current++
      auto.current = false
      stopPrompt()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [])
  const valid = (id: number) => generation.current === id
  async function listen(prompt: Parameters<typeof playPrompt>[0], confirming: boolean, id: number) {
    if (!valid(id) || document.hidden) return
    set(confirming ? 'readback' : 'prompt')
    await playPrompt(prompt)
    if (!valid(id) || document.hidden) return
    set(confirming ? 'confirm' : 'listen')
    start((n) => n + 1)
  }
  function begin() {
    if (!nickname.trim()) name(alias())
    allow(true)
    auto.current = true
    error('')
    repeats.current = 0
    const id = ++generation.current
    listen('question', false, id).catch(() => {
      if (valid(id)) leave('Audio playback was blocked. You can still record or type.')
    })
  }
  async function submit(confirmed = false) {
    if (sending.current) return
    const id = generation.current
    sending.current = true
    set('send')
    error('')
    auto.current = false
    try {
      ticket.current ||= newKey()
      await api('submit', token, {
        ticket: ticket.current,
        nickname,
        answer: answer.trim() || 'In recording',
        explanation: steps,
        consent,
        confirmed,
        proof: consent ? diagnosis?.proof : undefined,
        audio: await encode(clip),
      })
      if (!valid(id)) return
      announceAfterSend = Boolean(consent && diagnosis)
      location.replace(href('answer', ticket.current))
    } catch (e: any) {
      if (valid(id)) {
        set('edit')
        error(e.message || 'Could not send your answer. Try again.')
      }
    } finally {
      sending.current = false
    }
  }
  async function prepare(note: Clip, text: string, id: number, correction = false) {
    change(note)
    result(undefined)
    const numerical = spokenAnswer(text) || (correction && !heardNumbers(text).length ? answer : '')
    write(numerical)
    explain(text)
    set('diagnose')
    ticket.current ||= newKey()
    let next: Diagnosis = { bucket: 'manual' }
    try {
      next = await api('diagnose', token, {
        ticket: ticket.current,
        answer: numerical || 'In recording',
        explanation: text,
        consent: true,
      })
    } catch {
      if (valid(id)) allow(false)
    }
    if (!valid(id)) return
    result(next)
    await listen(next.bucket === 'manual' ? 'confirm' : next.bucket, true, id)
  }
  async function turn(note: Clip) {
    const yesNo = phase === 'confirm',
      id = generation.current
    if (!auto.current) {
      URL.revokeObjectURL(note.url)
      return
    }
    let keep = !yesNo
    try {
      if (!yesNo) {
        change(note)
        write('')
        explain('')
        result(undefined)
      }
      set(yesNo ? 'checking' : 'transcribe')
      const text = await transcribe(note, yesNo)
      if (!valid(id)) return
      if (!yesNo) {
        await prepare(note, text, id)
        return
      }
      const response = confirmation(text)
      if (response === 'yes') {
        await submit(true)
        return
      }
      if (response === 'unclear') {
        leave('I heard “' + text + '”. I need a clear yes. Check your answer before sending.')
        return
      }
      if (++repeats.current > 2) {
        leave('Check the recording or record one more time.')
        return
      }
      const correction = corrected(text)
      if (correction.split(/\s+/).length >= 2 || spokenAnswer(correction)) {
        keep = true
        await prepare(note, correction, id, true)
      } else await listen('again', false, id)
    } catch (e: any) {
      if (valid(id)) leave(e.message || 'Could not hear that. You can check your recording and send it.')
    } finally {
      if (!keep) URL.revokeObjectURL(note.url)
    }
  }
  async function manual(note: Clip) {
    if (steps.trim() && !window.confirm('Replace your current steps with this transcript?')) return
    const id = ++generation.current
    set('transcribe')
    error('')
    try {
      const text = await transcribe(note)
      if (valid(id)) {
        explain(text)
        write(answer.trim() || spokenAnswer(text))
        result(undefined)
      }
    } catch (e: any) {
      if (valid(id)) error(e.message || 'Keep the recording or type your steps.')
    } finally {
      if (valid(id)) set('edit')
    }
  }
  return (
    <div className="liveNarrow">
      <div className={styles.heading}>
        <h1>{data.title}</h1>
        <label>
          <span>Nickname</span>
          <input
            aria-label="Nickname"
            autoComplete="off"
            disabled={active}
            maxLength={32}
            value={nickname}
            onChange={(e) => name(e.target.value)}
          />
          <PencilLine size={15} />
        </label>
      </div>
      <div className="panel livePad liveForm">
        <Question />
        {phase === 'ready' && (
          <>
            <div>
              <h2>Talk me through it</h2>
              <p>Say your answer and your steps in Hindi, English or both. Pause when you’re done.</p>
            </div>
            <div className={styles.voiceStart}>
              <button className="primary" onClick={begin}>
                <Mic />
                Start voice
              </button>
              <small>
                Starting sends your voice to Sarvam for transcription and grouping. After the Hindi
                readback, say “haan” to submit or “nahi” to try again.
              </small>
              <button className="textBtn" onClick={() => set('edit')}>
                <Keyboard />
                Type instead
              </button>
            </div>
          </>
        )}
        {active && (
          <>
            <div role="status" className={styles.stage}>
              <AudioLines />
              <h2>{messages[phase]}</h2>
            </div>
            {diagnosis && (
              <div className={styles.preview}>
                <strong>{explanation[diagnosis.bucket]}</strong>
                <p>{answer && 'Answer · ' + answer}</p>
                <p>{steps}</p>
              </div>
            )}
            {auto.current && (
              <div hidden={phase !== 'listen' && phase !== 'confirm'}>
                <Recorder
                  student
                  autoStop
                  shortTurn={phase === 'confirm'}
                  startId={startId}
                  onError={() => leave(micError)}
                  change={(note) => {
                    if (note) void turn(note)
                  }}
                  lock={lock}
                />
              </div>
            )}
            {phase !== 'send' && (
              <button className="textBtn" onClick={() => leave()}>
                <PencilLine />
                Review or type instead
              </button>
            )}
          </>
        )}
        {editing && (
          <>
            <div>
              <h2>{clip ? 'Review your answer' : 'Explain your answer'}</h2>
              <p>
                {clip
                  ? 'Check your steps or send the recording as it is.'
                  : 'Type your working or add a voice note.'}
              </p>
            </div>
            <label>
              Your answer
              <input
                placeholder={clip ? 'In recording' : 'Separate values with commas'}
                maxLength={50}
                value={answer}
                onChange={(e) => {
                  write(e.target.value)
                  result(undefined)
                }}
              />
            </label>
            {clip && (
              <Picks
                text={steps}
                value={answer}
                write={(s) => {
                  write(s)
                  result(undefined)
                }}
              />
            )}
            <label>
              Your steps
              <textarea
                rows={3}
                maxLength={480}
                value={steps}
                placeholder="I started by…"
                onChange={(e) => {
                  explain(e.target.value)
                  result(undefined)
                }}
              />
            </label>
            <Recorder
              student
              clip={clip}
              change={(note) => {
                change(note)
                result(undefined)
                if (note && consent) void manual(note)
              }}
              lock={lock}
            />
            <label className="consent">
              <input type="checkbox" checked={consent} onChange={(e) => allow(e.target.checked)} />
              Use Sarvam for transcription and grouping. Optional.
            </label>
            {clip && consent && (
              <button className="outline" disabled={recording} onClick={() => manual(clip)}>
                <Languages />
                Transcribe recording
              </button>
            )}
            {err && (
              <div role="alert" className="error">
                {err}
              </div>
            )}
            <button
              className="primary"
              disabled={recording || !nickname.trim() || (!clip && (!answer.trim() || !steps.trim()))}
              onClick={() => submit()}
            >
              <Send />
              Submit answer
            </button>
          </>
        )}
        <small>
          Your teacher gets your answer, steps and any attached voice note until{' '}
          {dateLabel(data.expires)}. Use an alias and only record your own voice with permission.
        </small>
      </div>
    </div>
  )
}

function SpokenStep({
  retry = false,
  busy,
  commit,
}: {
  retry?: boolean
  busy: boolean
  commit: (value: string) => void
}) {
  const [value, write] = useState(''),
    [transcript, show] = useState(''),
    [err, error] = useState('')
  const [phase, set] = useState<'edit' | 'prompt' | 'listen' | 'wait'>('edit')
  const generation = useRef(0)
  function cancel(message = '') {
    generation.current++
    stopPrompt()
    set('edit')
    error(message)
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) cancel()
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      generation.current++
      stopPrompt()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [])
  async function begin() {
    const n = ++generation.current
    set('prompt')
    error('')
    document.querySelectorAll('audio').forEach((a) => a.pause())
    try {
      await playPrompt(retry ? 'retry' : 'followup')
      if (n === generation.current && !document.hidden) set('listen')
    } catch {
      if (n === generation.current) cancel('Could not play the question. Please try again.')
    }
  }
  async function capture(note: Clip) {
    const n = generation.current
    set('wait')
    try {
      const text = await transcribe(note)
      if (n !== generation.current) return
      if (retry) {
        show(text)
        const parsed = spokenAnswer(text)
        write(parsed)
        if (!parsed)
          error('Check what I heard. Tap the numbers you meant, try again or type your answer.')
      } else write(text)
    } catch (e: any) {
      if (n === generation.current) error(e.message || 'Try speaking again or type below.')
    } finally {
      URL.revokeObjectURL(note.url)
      if (n === generation.current) set('edit')
    }
  }
  return (
    <>
      {phase === 'edit' ? (
        <>
          <div className={styles.voiceStart}>
            <button className="primary" onClick={begin} disabled={busy}>
              <Mic />
              {retry ? 'Speak my answer' : 'Speak my next step'}
            </button>
            <small>
              Sarvam transcribes this recording. Only {retry ? 'the numbers' : 'your edited text'} will
              reach your teacher.
            </small>
          </div>
          {retry && transcript && (
            <>
              <p>“{transcript}”</p>
              <Picks text={transcript} value={value} write={write} />
            </>
          )}
          {retry ? (
            <label>
              New answer
              <input
                value={value}
                maxLength={50}
                placeholder="Separate values with commas"
                onChange={(e) => write(e.target.value)}
              />
            </label>
          ) : (
            <label>
              Your next step
              <textarea
                rows={3}
                value={value}
                maxLength={480}
                onChange={(e) => write(e.target.value)}
                placeholder="I got this value by…"
              />
            </label>
          )}
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <button
            className={value.trim() ? 'primary' : 'outline'}
            disabled={busy || !value.trim()}
            onClick={() => commit(value)}
          >
            {retry ? 'Check my retry' : 'Add my explanation'}
          </button>
        </>
      ) : (
        <>
          <div role="status" className={styles.stage}>
            <AudioLines />
            {phase === 'prompt'
              ? 'Listen to the question'
              : phase === 'listen'
                ? 'Speak now'
                : 'Transcribing…'}
          </div>
          {phase === 'listen' && (
            <Recorder
              student
              autoStop
              startId={1}
              change={(note) => {
                if (note) void capture(note)
              }}
              lock={() => {}}
              onError={() => cancel(micError)}
            />
          )}
          <button className="textBtn" onClick={() => cancel()}>
            Cancel and type
          </button>
        </>
      )}
    </>
  )
}

export function Student({ token, data, refresh }: Access) {
  const s = data.item
  const { busy, err, run } = useTask()
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (!announceAfterSend) return
      announceAfterSend = false
      if (!s.reply && !s.clarify && !document.hidden) void playPrompt('wait').catch(() => {})
    }, 75)
    return () => {
      window.clearTimeout(timeout)
      stopPrompt()
    }
  }, [token, s.reply, s.clarify])
  function act(op: string, value = '') {
    run(async () => {
      try {
        await api(op, token, { rev: s.rev, [op === 'clarify' ? 'detail' : 'retry']: value })
        if (op === 'withdraw') {
          location.replace('#removed')
          return
        }
      } finally {
        if (op !== 'withdraw') await refresh()
      }
    })
  }
  return (
    <div className="liveNarrow">
      <div className="liveKicker">
        {data.title} · {s.nickname} · {s.id.slice(0, 5)}
      </div>
      <div aria-live="polite">
        <h1>{s.retry ? 'Retry recorded' : s.reply ? 'Your teacher replied' : 'Answer submitted'}</h1>
      </div>
      {s.clarify === 1 && (
        <div className="panel livePad liveForm">
          <h2>One more step</h2>
          <p>What was the last thing you did before writing {s.answer}?</p>
          <SpokenStep busy={busy} commit={(v) => act('clarify', v)} />
          <small>Optional. Your first answer is already with your teacher.</small>
        </div>
      )}
      {s.reply ? (
        <div className="panel livePad liveForm" key={s.reply}>
          <h2 className="line">
            <CheckCircle2 />
            Feedback · {s.lang}
          </h2>
          {s.body && <p className="liveText">{s.body}</p>}
          {s.spoken === 1 && <Listen token={token} id={s.reply} reply automatic={!s.retry} />}
          <Question retry />
          {s.retry ? (
            <div role="status">
              <h3>
                {s.result === 'yes' ? 'Correct on retry' : 'Your teacher can help with the next step'}
              </h3>
              <p>
                You wrote {s.retry}.{' '}
                {s.result === 'yes'
                  ? 'Both values satisfy the equation.'
                  : s.result === 'more'
                    ? 'One solution is missing. Your teacher can see your attempt.'
                    : 'Check each value in the original equation. Your teacher can see your attempt.'}
              </p>
            </div>
          ) : (
            <SpokenStep retry busy={busy} commit={(v) => act('retry', v)} />
          )}
        </div>
      ) : (
        <div className="panel livePad liveForm">
          <h2 className="line">
            <Clock3 />
            Waiting for feedback
          </h2>
          <p>This page updates while it’s open. Save your private link to check back later.</p>
          {s.method === 'manual' && <small>Your teacher will review your steps manually.</small>}
        </div>
      )}
      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}
      <div className="livePrivate liveForm">
        <h3 className="line">
          <LockKeyhole />
          Your private return link
        </h3>
        <p>
          Keep this to yourself. Anyone with this link can read or delete your work until{' '}
          {dateLabel(data.expires)}.
        </p>
        <CopyLink label="Copy my private link" url={href('answer', token)} />
      </div>
      <details className="panel livePad">
        <summary>Your answer · {s.answer}</summary>
        <div className="liveForm">
          <p className="liveText">
            {s.explanation || 'Voice note'} {s.extra && ' · ' + s.extra}
          </p>
          {s.recorded === 1 && <Listen token={token} id={s.id} />}
          <button
            className="textBtn danger"
            disabled={busy}
            onClick={() => {
              if (confirm(withdraw)) act('withdraw')
            }}
          >
            <Trash2 />
            Delete my submission
          </button>
        </div>
      </details>
    </div>
  )
}
