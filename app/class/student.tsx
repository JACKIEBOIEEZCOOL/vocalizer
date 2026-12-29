'use client'
import { FollowUp, Transcript } from './dialogue'
import { pendingTurn } from '../dialogue'
import { ui, locale, preference } from '../locale'
import { languages, promptText } from '../languages'
import { VoiceLanguage, useVoiceLanguage } from './voice-language'
import { EditableName } from './editable-name'
import { InputModes, Picks, SpokenStep, VoiceSignal, micError, transcribe, type Phase } from './speech'
import { Resonance } from './resonance'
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
import { confirmation, corrected } from './voice'
import { playPrompt, stopPrompt } from './prompts'
import styles from './voice.module.css'

type Diagnosis = {
  bucket: string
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
// Ephemeral flag for the current tab only. Never persist access tokens.
let announceAfterSend = false
const withdraw = 'Permanently delete your answer, voice note and access to feedback?'
function alias() {
  const [a, b] = crypto.getRandomValues(new Uint16Array(2))
  return (
    ['Kite', 'Lime', 'Maple', 'Mango', 'Olive', 'River', 'Coral', 'Lotus'][a % 8] +
    ' ' +
    (100 + (b % 900))
  )
}
export function Join({ token, data }: Access) {
  const code = useVoiceLanguage()
  const [, , yes, no] = languages[code]
  const [nickname, name] = useState(alias),
    [answer, write] = useState(''),
    [steps, explain] = useState(''),
    [consent, allow] = useState(false)
  const [phase, set] = useState<Phase>('ready'),
    [diagnosis, result] = useState<Diagnosis>(),
    [err, error] = useState('')
  const { clip, change, recording, lock } = useClip()
  const generation = useRef(0),
    request = useRef<AbortController | null>(null),
    ticket = useRef(''),
    sending = useRef(false),
    repeats = useRef(0),
    auto = useRef(false)
  const active = phase !== 'ready' && phase !== 'edit'
  const editing = phase === 'edit'
  function leave(message = '') {
    if (sending.current) return
    generation.current++
    request.current?.abort()
    auto.current = false
    stopPrompt()
    set('edit')
    error(message)
    lock(false)
  }
  useEffect(() => {
    function hide() {
      if (document.hidden && auto.current) leave(ui("Paused. Check your work before sending."))
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      generation.current++
      request.current?.abort()
      auto.current = false
      stopPrompt()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [])
  const valid = (id: number) => generation.current === id
  async function listen(prompt: Parameters<typeof playPrompt>[0], confirming: boolean, id: number) {
    if (!valid(id) || document.hidden) return
    set(confirming ? 'readback' : 'prompt')
    await playPrompt(prompt, prompt === 'question' ? data.question : undefined, data.language)
    if (!valid(id) || document.hidden) return
    set(confirming ? 'confirm' : 'listen')
  }
  function begin() {
    if (!nickname.trim()) name(alias())
    result(undefined)
    allow(true)
    auto.current = true
    error('')
    repeats.current = 0
    const id = ++generation.current
    listen('question', false, id).catch(() => {
      if (valid(id)) leave(ui("Audio playback was blocked. You can still record or type."))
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
        preference: preference(),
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
        error(e.message || ui("Could not send your answer. Try again."))
      }
    } finally {
      sending.current = false
    }
  }
  async function prepare(note: Clip, text: string, id: number, numerical: string) {
    change(note)
    result(undefined)
    write(numerical)
    explain(text)
    if (!numerical) {
      leave(ui("I couldn’t confirm a new answer. Check the recording or try again."))
      return
    }
    set('diagnose')
    ticket.current ||= newKey()
    let next: Diagnosis = { bucket: 'manual' }
    try {
      next = await api('diagnose', token, {
        ticket: ticket.current,
        preference: preference(),
        answer: numerical || 'In recording',
        explanation: text,
        consent: true,
      }, request.current?.signal)
    } catch {
      if (valid(id)) allow(false)
    }
    if (!valid(id)) return
    result(next)
    const prompt = data.question || next.bucket === 'manual' ? 'confirm' : next.bucket
    await listen(prompt as Parameters<typeof playPrompt>[0], true, id)
  }
  async function turn(note: Clip) {
    const yesNo = phase === 'confirm',
      id = generation.current
    if (!auto.current) {
      URL.revokeObjectURL(note.url)
      return
    }
    // Never attach a cancelled take to an existing draft.
    let keep = !yesNo && !answer && !steps && !clip
    try {
      request.current = new AbortController()
      if (keep) change(note)
      set(yesNo ? 'checking' : 'transcribe')
      const { text, answer: extracted } = await transcribe(note, yesNo ? 'confirm' : 'explain', answer, request.current.signal)
      if (!valid(id)) return
      if (!yesNo) {
        keep = true
        await prepare(note, text, id, extracted)
        return
      }
      const response = confirmation(text, languages[code])
      if (response === 'yes') {
        await submit(true)
        return
      }
      // An unconfirmed correction invalidates the entire previous submission,
      // including its audio and signed diagnosis, even when re-recording fails.
      write('')
      result(undefined)
      if (response === 'unclear') {
        leave(ui("I heard “") + text + ui("”. I need a clear yes. Check your answer before sending."))
        return
      }
      change(undefined)
      explain('')
      if (++repeats.current > 2) {
        leave(ui("Check the recording or record one more time."))
        return
      }
      const correction = corrected(text, languages[code])
      if (correction) {
        keep = true
        await prepare(note, correction, id, extracted)
      } else await listen('again', false, id)
    } catch (e: any) {
      if (valid(id)) leave(e.message || ui("Could not hear that. You can check your recording and send it."))
    } finally {
      if (!keep) URL.revokeObjectURL(note.url)
    }
  }
  async function manual(note: Clip) {
    if (steps.trim() && !window.confirm(ui("Replace your current steps with this transcript?"))) return
    const id = ++generation.current
    set('transcribe')
    error('')
    try {
      request.current = new AbortController()
      const { text, answer: extracted } = await transcribe(note, 'explain', '', request.current.signal)
      if (valid(id)) {
        explain(text)
        write(extracted)
        result(undefined)
      }
    } catch (e: any) {
      if (valid(id)) error(e.message || ui("Keep the recording or type your steps."))
    } finally {
      if (valid(id)) set('edit')
    }
  }
  return (
    <div className="liveNarrow liveQuestion" data-phase={phase}>
      <div className={styles.heading}>
        <h1>{data.title}</h1>
        <EditableName label={ui("Nickname")} value={nickname} onChange={name} disabled={active} maxLength={32} />
      </div>
      <div className="panel livePad liveForm">
        {!active && <VoiceLanguage disabled={recording} />}
        <Question text={data.question} language={data.language} />
        {!active && <InputModes typing={editing} disabled={recording} switchTo={(next) => {
          error('')
          set(next ? 'edit' : 'ready')
        }} />}
        {phase === 'ready' && (
          <>
            <div className={styles.guide}>
              <h2>{ui("Talk me through it")}</h2>
              <p>{ui("Say your answer and your steps. Pause when you’re done.")}</p>
            </div>
            <div className={styles.voiceStart}>
              <button className="primary" onClick={begin}>
                <Resonance mode="ready" />
                <Mic />
                {ui("Start voice")}</button>
              <small>
                {ui('The app will send your recording to Sarvam to transcribe and group your answer.')}
                <br />{ui('To send')} · “{code === 'hi' ? 'हाँ / haan' : yes}” · {ui('To try again')} · “{code === 'hi' ? 'नहीं / nahi' : no}”
              </small>
              {(answer || steps || clip) && <button className="textBtn" onClick={() => set('edit')}>
                <PencilLine />{ui("Review draft")}</button>}
            </div>
          </>
        )}
        {active && (
          <>
            <div role="status" className={styles.stage}>
              <VoiceSignal phase={phase} />
              <h2>{phase === 'confirm' && (code !== 'hi' || locale() === 'hi')
                ? promptText(code, 'confirm') : ui(messages[phase])}</h2>
            </div>
            {diagnosis && (
              <div className={styles.preview}>
                <strong>{ui(data.question ? 'Check the words below before sending.' : explanation[diagnosis.bucket as keyof typeof explanation])}</strong>
                <p>{answer && ui("Answer ·") + ' ' + answer}</p>
                <p lang={code === 'od' ? 'or' : code}>{steps}</p>
              </div>
            )}
            {(phase === 'listen' || phase === 'confirm') && (
              <Recorder
                student
                autoStop
                key={phase}
                shortTurn={phase === 'confirm'}
                startId={1}
                onCancel={() => leave()}
                onError={() => leave(ui(micError))}
                change={(note) => {
                  if (note) void turn(note)
                }}
                lock={lock}
              />
            )}
            {phase === 'prompt' && (
              <button className="outline" onClick={stopPrompt}><Mic />{ui("Speak now")}</button>
            )}
            {(phase === 'readback' || phase === 'confirm') && (
              <div className={styles.confirmActions}>
                <button className="outline" onClick={() => {
                  generation.current++
                  stopPrompt()
                  result(undefined)
                  set('listen')
                }}>{ui("Try again")}</button>
                <button className="primary" onClick={() => {
                  if (sending.current) return
                  generation.current++
                  stopPrompt()
                  lock(false)
                  void submit(true)
                }}><Send />{ui("Send answer")}</button>
              </div>
            )}
            {phase !== 'send' && (
              <button className="textBtn" onClick={() => leave()}>
                <PencilLine />
                {ui("Review or type instead")}</button>
            )}
          </>
        )}
        {editing && (
          <>
            <div>
              <h2>{clip ? ui("Review your answer") : ui("Explain your answer")}</h2>
              <p>
                {clip
                  ? ui("Check your steps or send the recording as it is.")
                  : ui("Type your working, or switch to Voice.")}
              </p>
            </div>
            <label>
              {ui("Your answer")}<input
                placeholder={clip ? ui("In recording") : ui("Separate values with commas")}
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
              {ui("Your steps")}<textarea
                rows={3}
                maxLength={480}
                value={steps}
                placeholder={ui("I started by…")}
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
                if (note && clip) { write(''); explain('') }
                result(undefined)
                if (note && consent) void manual(note)
              }}
              lock={lock}
            />
            <label className="consent">
              <input type="checkbox" checked={consent} onChange={(e) => allow(e.target.checked)} />
              {ui("Use Sarvam for transcription and grouping. Optional.")}</label>
            {clip && consent && (
              <button className="outline" disabled={recording} onClick={() => manual(clip)}>
                <Languages />
                {ui("Transcribe recording")}</button>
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
              {ui("Submit answer")}</button>
          </>
        )}
        <small>
          {ui("Your teacher gets your answer, steps and any attached voice note until")}{' '}
          {dateLabel(data.expires)}{ui(". Use an alias and only record your own voice with permission.")}</small>
      </div>
    </div>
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
  function act(op: string, value = '', consent = false) {
    run(async () => {
      try {
        await api(op, token, op === 'clarify'
          ? { rev: s.rev, detail: value, consent, language: preference() }
          : { rev: s.rev, retry: value })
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
    <div className="liveNarrow liveReturn">
      <VoiceLanguage disabled={busy} />
      <div className="liveKicker">
        {data.title} · {s.nickname} · {s.id.slice(0, 5)}
      </div>
      <div aria-live="polite">
        <h1>{s.retry ? ui("Retry recorded") : s.reply ? ui("Your teacher replied") : ui("Answer submitted")}</h1>
      </div>
      {s.clarify === 1 && (
        <div className="panel livePad liveForm">
          <p className="liveText">{data.question || 'x² = 3x'} · {ui("Answer")} {s.answer}</p>
          {s.dialogue && pendingTurn(s.dialogue)
            ? <FollowUp turns={s.dialogue} busy={busy} commit={(v, consent) => act('clarify', v, consent)} />
            : <>
              <h2>{ui("Add the step you took")}</h2>
              <SpokenStep busy={busy} commit={v => act('clarify', v)} />
            </>}
        </div>
      )}
      {s.reply ? (
        <div className="panel livePad liveForm" key={s.reply}>
          <h2 className="line">
            <CheckCircle2 />
            {ui("Feedback ·")} {s.translation && s.preference ? languages[s.preference][1] : s.lang}
          </h2>
          {s.translation && s.preference ? <>
            <p className="liveText" lang={s.preference === 'od' ? 'or' : s.preference}>{s.translation}</p>
            <details>
              <summary>{ui("Original")} · {s.lang}</summary>
              <p className="liveText">{s.body}</p>
            </details>
            {s.spoken === 1 && <small>{ui("Voice note")} · {s.lang}</small>}
          </> : s.body && <p className="liveText">{s.body}</p>}
          {s.spoken === 1 && <Listen token={token} id={s.reply} reply automatic={!s.retry} />}
          <Question retry text={data.retryQuestion} language={data.language} />
          {s.retry ? (
            <div role="status" data-retry-result={s.result}>
              <h3>
                {s.result === 'yes' ? ui("Correct on retry") : ui("Your teacher can help with the next step")}
              </h3>
              <p>
                {ui("You wrote")} {s.retry}.{' '}
                {s.result === 'yes'
                  ? data.question ? ui("Your answer matches the key.") : ui("Both values satisfy the equation.")
                  : s.result === 'more'
                    ? ui("One solution is missing. Your teacher can see your attempt.")
                    : data.question ? ui("Your teacher can help with the next step") : ui("Check each value in the original equation. Your teacher can see your attempt.")}
              </p>
            </div>
          ) : (
            <SpokenStep retry question={data.retryQuestion} language={data.language} busy={busy} commit={(v) => act('retry', v)} />
          )}
        </div>
      ) : s.clarify ? null : (
        <div className="panel livePad liveForm">
          <h2 className="line">
            <Clock3 />
            {ui("Waiting for feedback")}</h2>
          <p>{ui("This page updates while it’s open. Save your private link to check back later.")}</p>
          {s.method === 'manual' && <small>{ui("Your teacher will review your steps manually.")}</small>}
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
          {ui("Your private return link")}</h3>
        <p>
          {ui("Keep this to yourself. Anyone with this link can read or delete your work until")}{' '}
          {dateLabel(data.expires)}.
        </p>
        <CopyLink label={ui("Copy my private link")} url={href('answer', token)} />
      </div>
      <details className="panel livePad">
        <summary>{ui("Your answer ·")} {s.answer}</summary>
        <div className="liveForm">
          <p className="liveText">
            {s.explanation || ui("Voice note")} {!s.dialogue?.length && s.extra && ' · ' + s.extra}
          </p>
          <Transcript turns={s.dialogue} />
          {s.recorded === 1 && <Listen token={token} id={s.id} />}
          <button
            className="textBtn danger"
            disabled={busy}
            onClick={() => {
              if (confirm(ui(withdraw))) act('withdraw')
            }}
          >
            <Trash2 />
            {ui("Delete my submission")}</button>
        </div>
      </details>
    </div>
  )
}
