'use client'
import type { Turn } from '../dialogue'
import type { Language } from '../voice-locales'
import type { Lesson } from '../lesson'
import { ui } from '../locale'
import { locale } from '../locale'
import { useState, useEffect, useRef, useCallback } from 'react'
import { Copy, Check, Volume2 } from 'lucide-react'
import { Voice, type Clip } from '../audio'

export type Entry = {
  id: string
  preference?: Language | null
  translation?: string
  nickname: string
  answer: string
  explanation: string
  extra: string
  dialogue?: Turn[]
  recorded: number
  bucket: string
  method: string
  review?: 'unclear' | 'limit' | 'waiting' | null
  quote: string
  rev: number
  reply: string | null
  body: string | null
  spoken: number
  lang: string | null
  retry: string | null
  result: string | null
  clarify?: number
  instant?: number
}
export type Room = {
  lesson?: Lesson
  question?: string
  language?: string
  retryQuestion?: string
  title: string
  expires: number
  invite: string
  items: Entry[]
  item: Entry
  prepared?: { id: string; bucket: string; lang: string }[]
}
export type Access = { token: string; data: Room; refresh: () => Promise<void> }
export function newKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
export const href = (role: string, key: string) => location.origin + '/class#' + role + '=' + key
export const dateLabel = (n: number) =>
  new Date(n).toLocaleDateString((locale() === 'od' ? 'or' : locale()) + '-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
type Fields = Record<string, unknown>
type ReadOp = 'teacher' | 'student' | 'info'
type Diagnosis = {
  bucket: string
  proof?: string
}
export function api(op: 'recording' | 'listen', key: string, fields: Fields): Promise<Blob>
export function api(op: 'related', key: string, fields: Fields): Promise<{ indices: number[] }>
export function api(op: 'compare', key: string, fields: Fields): Promise<{ scores: { id: string; probability: number }[] }>
export function api(op: 'translate', key: string, fields: Fields): Promise<{ translation: string }>
export function api(op: 'generate', key: string, fields: Fields): Promise<Lesson>
export function api(op: 'diagnose', key: string, fields: Fields, signal?: AbortSignal): Promise<Diagnosis>
export function api(op: 'send', key: string, fields: Fields): Promise<{ count: number }>
export function api(op: ReadOp, key: string): Promise<Room>
export function api(op: string, key: string, fields?: Fields): Promise<unknown>
export async function api(op: string, key: string, fields: Fields = {}, signal?: AbortSignal) {
  const res = await fetch('/api/classroom', {
    method: 'POST',
    headers: { 'X-PhirSe': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, key, ...fields }),
    cache: 'no-store',
    signal: signal && AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(40000)]) : AbortSignal.timeout(40000),
  })
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null
    throw Object.assign(new Error(data?.error || ui("Connection failed. Try again.")), {
      status: res.status,
    })
  }
  if (op === 'recording' || op === 'listen') return res.blob()
  return res.json()
}
export function useRoom(op: ReadOp, token: string) {
  const [data, set] = useState<Room>(),
    [err, error] = useState(''),
    seq = useRef(0)
  const refresh = useCallback(async () => {
    const n = ++seq.current
    try {
      const room = await api(op, token)
      if (n === seq.current) {
        set(room)
        error('')
      }
    } catch (e: any) {
      if (n === seq.current) {
        if (e.status === 404) set(undefined)
        error(e.message || ui("Could not connect."))
      }
    }
  }, [op, token])
  useEffect(() => {
    let active = true,
      timer = 0
    async function poll() {
      clearTimeout(timer)
      if (!document.hidden) await refresh()
      if (active && op !== 'info') {
        clearTimeout(timer)
        timer = window.setTimeout(poll, 5000)
      }
    }
    poll()
    document.addEventListener('visibilitychange', poll)
    return () => {
      seq.current++
      active = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [op, refresh])
  return { data, err, refresh }
}
export function useTask() {
  const [busy, working] = useState(false),
    [err, error] = useState(''),
    lock = useRef(false)
  async function run(fn: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    working(true)
    error('')
    try {
      await fn()
    } catch (e: any) {
      error(e.message || ui("Try again."))
    } finally {
      working(false)
      lock.current = false
    }
  }
  return { run, busy, err }
}
export function CopyLink({
  url,
  label,
  primary = false,
}: {
  url: string
  label: string
  primary?: boolean
}) {
  const [done, set] = useState(false),
    [manual, show] = useState(false)
  return (
    <>
      <button
        type="button"
        className={primary ? 'primary' : 'outline'}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url)
            set(true)
            setTimeout(() => set(false), 2500)
          } catch {
            show(true)
          }
        }}
      >
        {done ? <Check /> : <Copy />}
        {done ? ui("Copied") : label}
      </button>
      {manual && <input readOnly aria-label={label} onFocus={(e) => e.target.select()} value={url} />}
    </>
  )
}
export function useClip() {
  const [clip, change] = useState<Clip>(),
    [recording, lock] = useState(false)
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url)
    },
    [clip],
  )
  return { clip, change, recording, lock }
}
export async function encode(clip?: Clip) {
  const blob = clip?.blob
  if (!blob) return null
  return new Promise<string>((ok, no) => {
    const reader = new FileReader()
    reader.onload = () => ok(String(reader.result).split(',')[1])
    reader.onerror = () => no(new Error(ui("Could not read this recording.")))
    reader.readAsDataURL(blob)
  })
}
type ListenProps = { id: string; token: string; teacher?: boolean; reply?: boolean; automatic?: boolean }
export function Listen(props: ListenProps) {
  return <Recording key={props.id} {...props} />
}
function Recording({ id, token, teacher = false, reply = false, automatic = false }: ListenProps) {
  const [clip, change] = useState<Clip>(),
    [err, error] = useState(''),
    [attempt, retry] = useState(0)
  const placeholder = useRef<HTMLDivElement>(null)
  const label = reply ? ui("teacher reply") : ui("student recording")
  useEffect(() => {
    let active = true,
      url: string | undefined,
      observer: IntersectionObserver | undefined
    async function load() {
      observer?.disconnect()
      await Promise.resolve()
      if (!active) return
      try {
        const blob: Blob = await api(teacher ? 'recording' : 'listen', token, {
          id,
          kind: reply ? 'reply' : 'student',
        })
        const buffer = await blob.arrayBuffer()
        if (!active) return
        const samples = new Int16Array(buffer, 44),
          peaks: number[] = Array(118).fill(0)
        samples.forEach((s, i) => {
          const k = Math.floor((i * 118) / samples.length)
          peaks[k] = Math.max(peaks[k], Math.abs(s))
        })
        const peak = Math.max(160, ...peaks)
        url = URL.createObjectURL(blob)
        change({
          url,
          duration: samples.length / 16000,
          bars: peaks.map((p) => Math.round(7 + 92 * (p / peak) ** 0.62)),
          blob,
        })
      } catch {
        if (active) error(ui("Could not load the recording."))
      }
    }
    // Fetch a student's feedback immediately. A roster can contain up to sixty clips.
    if ((!teacher && reply) || attempt > 0 || !window.IntersectionObserver || !placeholder.current)
      void load()
    else {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) void load()
        },
        { rootMargin: '180px 0px' },
      )
      observer.observe(placeholder.current)
    }
    return () => {
      active = false
      observer?.disconnect()
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, token, teacher, reply, attempt])
  if (clip) return <Voice name={label} clip={clip} automatic={automatic && reply && !teacher} />
  return (
    <div ref={placeholder}>
      {err ? (
        <div className="line wrap">
          <small role="alert">{err}</small>
          <button
            type="button"
            className="textBtn"
            onClick={() => {
              error('')
              retry((n) => n + 1)
            }}
          >
            <Volume2 />
            {ui("Retry")} {label}
          </button>
        </div>
      ) : (
        <small className="line">
          <Volume2 />
          {ui("Loading")} {label}…
        </small>
      )}
    </div>
  )
}
export function Question({ retry = false, text, language }: { retry?: boolean; text?: string; language?: string }) {
  if (text) return (
    <div className="liveEquation authored">
      <small>{ui(retry ? 'Try a new question' : 'Question')}</small>
      <p lang={language === 'od' ? 'or' : language}>{text}</p>
    </div>
  )
  return (
    <div className="liveEquation">
      <div>
        <small>{retry ? ui("Try a new equation") : ui("Quadratic equations")}</small>
        <strong>{retry ? 'y² = 7y' : 'x² = 3x'}</strong>
      </div>
      <p>{ui("Find all real solutions.")}</p>
    </div>
  )
}
