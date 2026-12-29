'use client'
import { ui } from '../locale'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AudioLines, Hourglass, Keyboard, Mic, PencilLine, Send, Volume2 } from 'lucide-react'
import { Recorder, type Clip } from '../audio'
import { playPrompt, stopPrompt } from './prompts'
import { Resonance } from './resonance'
import { preferredLanguage, useLanguageLock } from './voice-language'
import { heardNumbers } from './voice'
import styles from './voice.module.css'

export type Phase =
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

export const micError = 'Microphone unavailable. Type your steps or try recording again.'

export async function transcribe(clip: Clip, turn: 'confirm' | 'explain' | 'retry' | 'followup' | 'question' | 'reply' = 'explain', previous = '', signal?: AbortSignal, language = preferredLanguage()) {
  const res = await fetch('/api/sarvam', {
    method: 'POST',
    headers: {
      'Content-Type': 'audio/wav',
      'X-PhirSe': '1',
      'X-PhirSe-Turn': turn,
      'X-PhirSe-Language': language,
      ...(turn === 'confirm' && previous ? { 'X-PhirSe-Previous': previous } : {}),
    },
    body: clip.blob,
    signal: signal && AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(35000)]) : AbortSignal.timeout(35000),
  })
  const result = (await res.json()) as { text?: string; answer?: string; error?: string }
  if (!res.ok || typeof result.text !== 'string' || !result.text.trim())
    throw new Error(result.error || ui("Couldn’t hear that. Try recording again."))
  if (result.text.length > 480) throw new Error(ui("Try a shorter recording or edit your steps."))
  return { text: result.text.trim(), answer: typeof result.answer === 'string' ? result.answer : '' }
}

export function InputModes({ typing, switchTo, disabled = false }: {
  typing: boolean
  switchTo: (typing: boolean) => void
  disabled?: boolean
}) {
  return (
    <div className={styles.modes} role="group" aria-label={ui("Answer method")}>
      <button type="button" aria-pressed={!typing} disabled={disabled}
        onClick={() => typing && switchTo(false)}>
        <Mic aria-hidden="true" />{ui("Voice")}</button>
      <button type="button" aria-label={typing ? ui("Type") : ui("Type instead")} aria-pressed={typing}
        disabled={disabled} onClick={() => !typing && switchTo(true)}>
        <Keyboard aria-hidden="true" />{ui("Type")}</button>
    </div>
  )
}

export function Picks({ text, value, write }: { text: string; value: string; write: (s: string) => void }) {
  const choices = heardNumbers(text)
  return choices.length ? (
    <div className={styles.choices}>
      <small>{ui("Numbers I heard")}</small>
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

export function VoiceSignal({ phase }: { phase: Phase | 'wait' }) {
  const listening = phase === 'listen' || phase === 'confirm'
  const speaking = phase === 'prompt' || phase === 'readback'
  const sending = phase === 'send'
  const Signal = listening ? AudioLines : speaking ? Volume2 : sending ? Send : Hourglass
  const style = listening
    ? styles.listening
    : speaking
      ? styles.speaking
      : sending
        ? styles.sending
        : styles.thinking
  return (
    <span aria-hidden="true" className={styles.signal + ' ' + style}>
      <Resonance mode={listening ? 'listen' : speaking ? 'speak' : sending ? 'send' : 'think'} />
      <Signal />
    </span>
  )
}

export function SpokenStep({
  retry = false,
  manualOnly = false,
  permissions,
  question,
  language,
  busy,
  commit,
  sample,
}: {
  retry?: boolean
  manualOnly?: boolean
  permissions?: ReactNode
  question?: string
  language?: string
  busy: boolean
  commit: (value: string) => void
  sample?: { input?: string; result?: ReactNode }
}) {
  const [value, write] = useState(sample?.input ?? ''),
    [editing, setTyping] = useState(false),
    [transcript, show] = useState(''),
    [err, error] = useState('')
  const [phase, set] = useState<'edit' | 'prompt' | 'listen' | 'wait'>('edit')
  useLanguageLock(phase !== 'edit')
  const generation = useRef(0)
  const request = useRef<AbortController | null>(null)
  const field = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)
  const typing = editing || manualOnly
  const max = retry ? 50 : sample ? 300 : 480
  const label = retry ? ui("New answer") : sample ? ui("Add the step you took") : ui("Your next step")
  const action = sample
    ? retry ? ui("Check answer") : ui("Return to teacher review")
    : retry ? ui("Check my retry") : ui("Add my explanation")
  function openEditor() {
    setTyping(true)
    error('')
    requestAnimationFrame(() => field.current?.focus())
  }

  function cancel(message = '') {
    generation.current++
    request.current?.abort()
    stopPrompt()
    set('edit')
    if (message) setTyping(true)
    error(message)
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) cancel()
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      generation.current++
      request.current?.abort()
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
      await playPrompt(retry ? 'retry' : 'followup', question, language)
      if (n === generation.current && !document.hidden) set('listen')
    } catch {
      if (n === generation.current) cancel(ui("Could not play the question. Please try again."))
    }
  }
  async function capture(note: Clip) {
    const n = generation.current
    request.current = new AbortController()
    set('wait')
    try {
      const { text, answer: parsed } = await transcribe(note, retry ? 'retry' : 'followup', '', request.current.signal)
      if (n !== generation.current) return
      if (!retry && text.length > max) throw Error(ui("Try a shorter recording or type your step."))
      setTyping(false)
      if (retry) {
        show(text)
        write(parsed)
        if (!parsed)
          error(ui("Check what I heard. Tap the numbers you meant, try again or type your answer."))
      } else write(text)
    } catch (e: any) {
      if (n === generation.current) {
        error(e.message || ui("Try speaking again or type below."))
        setTyping(true)
      }
    } finally {
      URL.revokeObjectURL(note.url)
      if (n === generation.current) set('edit')
    }
  }
  return (
    <>
      {phase === 'edit' ? (
        <>
          {!manualOnly && <InputModes typing={typing} disabled={busy}
            switchTo={(next) => next ? openEditor() : setTyping(false)} />}
          {retry && transcript && (
            <>
              <p className={styles.heard}>“{transcript}”</p>
              {(typing || !value) && (
                <Picks text={transcript} value={value} write={(v) => { write(v); error('') }} />
              )}
            </>
          )}
          {typing ? (
            <label>
              {sample && retry ? ui("All real solutions, separated by commas") : label}
              {retry ? (
                <input
                  id={sample ? 'retry' : undefined}
                  ref={(el) => { field.current = el }}
                  value={value}
                  maxLength={max}
                  onChange={(e) => { write(e.target.value); error('') }}
                  placeholder={ui("Separate values with commas")}
                />
              ) : (
                <textarea
                  disabled={busy}
                  id={sample ? 'follow' : undefined}
                  ref={(el) => { field.current = el }}
                  rows={3}
                  value={value}
                  maxLength={max}
                  onChange={(e) => { write(e.target.value); error('') }}
                  placeholder={ui("I got this value by…")}
                />
              )}
            </label>
          ) : (
            <div hidden={!value} className={styles.draft}>
              {value && (
                <div role="status">
                  <small>{label}</small>
                  <strong data-spoken-value>{value}</strong>
                </div>
              )}
              {value && <button className="textBtn" disabled={busy} onClick={openEditor}>
                <PencilLine />{ui("Edit")}</button>}
            </div>
          )}
          {err && (
            <p className="error" role="alert">{err}</p>
          )}
          {(typing || value.trim()) && (
            <button
              className={value.trim() ? 'primary' : 'outline'}
              disabled={busy || !value.trim() || value.length > max}
              onClick={() => commit(value)}
            >
              {action}
            </button>
          )}
          {!typing && <>
            <div className={styles.voiceStart}>
              <button className={value.trim() ? 'outline' : 'primary'} onClick={begin} disabled={busy}>
                <Mic />
                {retry ? ui("Speak my answer") : ui("Speak my next step")}
              </button>
              <small>
                {sample ? ui("Sarvam transcribes this recording. Only the text is used in this sample class.")
                  : ui("Sarvam transcribes this recording.") + ' ' + (retry
                    ? ui("Only your numbers will reach the teacher.")
                    : ui("Only your edited text will reach the teacher."))}
              </small>
            </div>
          </>}
          {permissions}
          {sample?.input === value && sample.result}
        </>
      ) : (
        <>
          <div role="status" className={styles.stage}>
            <VoiceSignal phase={phase} />
            {phase === 'prompt'
              ? ui("Listen to the question")
              : phase === 'listen'
                ? ui("Speak now")
                : ui("Transcribing…")}
          </div>
          {phase === 'prompt' && <button className="outline" onClick={stopPrompt}>
            <Mic />{ui("Speak now")}</button>}
          {phase === 'listen' && (
            <Recorder
              student
              autoStop
              startId={1}
              change={(note) => {
                if (note) void capture(note)
              }}
              lock={() => {}}
              onCancel={() => cancel()}
              onError={() => cancel(ui(micError))}
            />
          )}
          <button className="textBtn" onClick={() => { cancel(); openEditor() }}>
            {ui("Cancel and type")}</button>
        </>
      )}
    </>
  )
}
