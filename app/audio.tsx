'use client'
import { ui } from './locale'
import { turnEnd } from './class/turn-end'
import { useRef, useState, useEffect, useLayoutEffect } from 'react'
import { Mic, Pause, Play, Square, Trash2, RotateCcw } from 'lucide-react'

export type Clip = { url: string; duration: number; bars: number[]; blob?: Blob }
const clock = (n: number) => '0:' + String(Math.floor(n)).padStart(2, '0')
export function Voice({
  clip,
  name,
  cue,
  automatic = false,
}: {
  clip: Clip
  name: string
  cue?: number[]
  automatic?: boolean
}) {
  const excerpt = useRef(false)
  // The static host can ignore byte ranges. Load once and seek on a stable
  // blob, never replace the source while the student is already playing.
  const sample = clip.url.startsWith('/examples/')
  const [cached, setCached] = useState<{ original: string; url: string }>()
  const [attempt, retry] = useState(0)
  const src = sample ? (cached?.original === clip.url ? cached.url : undefined) : clip.url
  const el = useRef<HTMLAudioElement>(null)
  const attempted = useRef('')
  const [pos, time] = useState(0),
    [on, playing] = useState(false),
    [speed, rate] = useState(1),
    [fail, error] = useState(false)
  useLayoutEffect(() => {
    const audio = el.current
    excerpt.current = false
    time(0)
    rate(1)
    playing(false)
    error(false)
    return () => { audio?.pause() }
  }, [clip.url])
  useEffect(() => {
    if (!sample) return
    const controller = new AbortController()
    let url = ''
    const timer = window.setTimeout(() => controller.abort(), 15000)
    let alive = true
    void fetch(clip.url, { signal: controller.signal, cache: attempt ? 'reload' : 'default' })
      .then(async (response) => {
        if (!response.ok) throw Error()
        const blob = await response.blob()
        if (!alive) return
        url = URL.createObjectURL(blob)
        setCached({ original: clip.url, url })
      })
      .catch(() => { if (alive) error(true) })
      .finally(() => clearTimeout(timer))
    return () => {
      alive = false
      clearTimeout(timer)
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [clip.url, sample, attempt])
  useEffect(() => {
    if (!src || !automatic || attempted.current === clip.url) return
    attempted.current = clip.url
    const audio = el.current
    if (!audio || !audio.paused || document.hidden || document.querySelector('[data-recording]')) return
    if (Array.from(document.querySelectorAll('audio')).some((a) => !a.paused)) return
    // Mobile browsers may require a fresh tap. Leave Play available without showing a false error.
    void audio.play().catch(() => {})
  }, [automatic, clip.url, src])
  const zoom = (position: number, part = false) => {
    const a = el.current!
    excerpt.current = part
    a.currentTime = position
    void a.play().catch((e) => {
      if (el.current === a && e.name !== 'AbortError') error(true)
    })
  }
  return (
    <div className="track">
      <div className="voice">
        <audio
          key={clip.url}
          ref={el}
          preload={sample ? 'auto' : 'metadata'}
          src={src}
          onError={() => error(true)}
          onPlay={(e) => {
            document.querySelectorAll('audio').forEach((a) => {
              if (a !== e.currentTarget) a.pause()
            })
            error(false)
            playing(true)
          }}
          onPause={() => playing(false)}
          onTimeUpdate={(e) => {
            time(e.currentTarget.currentTime)
            if (excerpt.current && cue && e.currentTarget.currentTime > cue[1] + 0.08) {
              excerpt.current = false
              e.currentTarget.pause()
              e.currentTarget.currentTime = 0
            }
          }}
          onEnded={() => {
            playing(false)
            time(0)
          }}
        />
        <button
          type="button"
          className="play"
          disabled={!src && !fail}
          aria-label={fail ? ui("Retry playback") : !src ? ui("Loading audio…") : (on ? ui("Pause") + ' ' : ui("Play") + ' ') + name}
          onClick={() => {
            const a = el.current!
            excerpt.current = false
            if (fail && sample) {
              error(false)
              setCached(undefined)
              retry((n) => n + 1)
            } else if (!a.paused) a.pause()
            else {
              if (fail) a.load()
              zoom(a.ended ? 0 : a.currentTime)
            }
          }}
        >
          {fail ? <RotateCcw /> : on ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <div className="wave">
          <svg viewBox="0 0 472 66" preserveAspectRatio="none" aria-hidden="true">
            {clip.bars.map((v, i) => (
              <rect
                x={i * 4}
                width="2.4"
                rx="1.2"
                key={i}
                y={33 - v * 0.31}
                height={v * 0.62}
                className={
                  pos / clip.duration > i / clip.bars.length
                    ? 'played'
                    : cue &&
                        (i / clip.bars.length) * clip.duration >= cue[0] &&
                        (i / clip.bars.length) * clip.duration <= cue[1]
                      ? 'cuebar'
                      : 'peak'
                }
              />
            ))}
          </svg>
          <input
            disabled={!src || fail}
            type="range"
            min={0}
            max={clip.duration}
            step=".01"
            value={pos}
            aria-label={ui("Seek") + ' ' + name}
            aria-valuetext={clock(pos) + ' ' + ui("of") + ' ' + clock(Math.ceil(clip.duration))}
            onChange={(e) => {
              excerpt.current = false
              el.current!.currentTime = Number(e.target.value)
              time(+e.target.value)
            }}
          />
        </div>
        <span className="time">
          {fail ? ui("Unavailable") : clock(pos) + ' / ' + clock(Math.ceil(clip.duration))}
        </span>
        <button
          type="button"
          disabled={!src || fail}
          className="speed"
          aria-label={ui("Playback speed") + ' ' + speed + ' ' + ui("times")}
          onClick={() => {
            const n = speed === 1 ? 1.25 : speed === 1.25 ? 1.5 : speed === 1.5 ? 2 : 1
            el.current!.playbackRate = n
            rate(n)
          }}
        >
          {speed}×
        </button>
      </div>
      {cue && (
        <button type="button" className="excerpt" disabled={!src || fail} onClick={() => zoom(Math.max(0, cue[0] - 0.12), true)}>
          <Play />
          {ui("Play highlighted words")}</button>
      )}
    </div>
  )
}
async function makeWav(blob: Blob, max: number): Promise<Clip> {
  const ctx = new AudioContext()
  try {
    const a = await ctx.decodeAudioData(await blob.arrayBuffer())
    const n = Math.min(16000 * max, Math.floor(16000 * a.duration))
    if (n < 5000) throw Error(ui("Please record for at least one second."))
    const off = new OfflineAudioContext(1, n, 16000),
      src = off.createBufferSource()
    src.buffer = a
    src.connect(off.destination)
    src.start()
    const samples = (await off.startRendering()).getChannelData(0)
    const buf = new ArrayBuffer(44 + n * 2)
    const v = new DataView(buf)
    const u = (i: number, val: number) => v.setUint32(i, val, true)
    v.setUint32(0, 0x52494646)
    u(4, n * 2 + 36)
    v.setUint32(8, 0x57415645)
    v.setUint32(12, 0x666d7420)
    u(16, 16)
    u(20, 65537)
    u(24, 16000)
    u(28, 32000)
    u(32, 1048578)
    v.setUint32(36, 0x64617461)
    u(40, n * 2)
    const peaks: number[] = Array(118).fill(0)
    for (let i = 0; i < n; i++) {
      const x = Math.min(1, Math.max(-1, samples[i]))
      v.setInt16(44 + i * 2, x * 32767, true)
      const j = Math.floor((i * 118) / n)
      peaks[j] = Math.max(peaks[j], Math.abs(x))
    }
    const maxAmp = Math.max(0.005, ...peaks)
    const file = new Blob([buf], { type: 'audio/wav' })
    return {
      url: URL.createObjectURL(file),
      blob: file,
      duration: n / 16000,
      bars: peaks.map((x) => Math.round(7 + 92 * Math.pow(x / maxAmp, 0.62))),
    }
  } finally {
    await ctx.close()
  }
}
// Analyse locally. Never route microphone input to the speakers.
function stopAfterPause(
  stream: MediaStream,
  stop: () => void,
  shortTurn: boolean,
  meter: HTMLCanvasElement | null,
) {
  let context: AudioContext | undefined
  let timer = 0
  const release = () => {
    window.clearInterval(timer)
    if (context && context.state !== 'closed') void context.close().catch(() => {})
  }
  try {
    const ctx = new AudioContext()
    context = ctx
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 2048
    ctx.createMediaStreamSource(stream).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    const gate = turnEnd(shortTurn)
    timer = window.setInterval(() => {
      if (ctx.state !== 'running') return
      analyser.getFloatTimeDomainData(samples)
      let energy = 0
      for (const s of samples) energy += s * s
      const rms = Math.sqrt(energy / samples.length)
      // Share only the current amplitude with this question's visual meter.
      meter?.dispatchEvent(new CustomEvent('level', { detail: rms }))
      if (gate.update(rms)) stop()
    }, gate.sampleMs)
    return release
  } catch {
    release()
    return null
  }
}
export function Recorder({
  clip,
  change,
  student = false,
  recordLabel,
  lock,
  autoStop = false,
  shortTurn = false,
  startId = 0,
  onCancel,
  onError,
}: {
  clip?: Clip
  change: (c?: Clip) => void
  student?: boolean
  recordLabel?: string
  lock: (s: boolean) => void
  autoStop?: boolean
  shortTurn?: boolean
  startId?: number
  onCancel?: () => void
  onError?: () => void
}) {
  const max = student ? 20 : 30
  const [state, set] = useState(''),
    [sec, count] = useState(0),
    [err, msg] = useState('')
  const host = useRef<HTMLDivElement>(null)
  const rec = useRef<MediaRecorder | null>(null),
    gen = useRef(0),
    interval = useRef(0),
    triggered = useRef(0),
    silence = useRef<(() => void) | null>(null)
  function end() {
    window.clearInterval(interval.current)
    silence.current?.()
    silence.current = null
    const r = rec.current
    if (r) {
      rec.current = null
      if (r.state !== 'inactive') r.stop()
      r.stream.getTracks().forEach((t) => t.stop())
    }
  }
  useEffect(() => {
    return () => {
      gen.current++
      end()
    }
  }, [])
  useEffect(() => {
    if (startId <= triggered.current || state) {
      triggered.current = startId
      return
    }
    // React can mount, clean up and replay effects before the first task.
    // Only the surviving gesture should open a microphone.
    let active = true
    queueMicrotask(() => {
      if (!active) return
      triggered.current = startId
      void start()
    })
    return () => {
      active = false
    }
  }, [startId])
  async function start() {
    if (state === 'on') {
      end()
      return
    }
    if (state === 'wait') {
      gen.current++
      set('')
      lock(false)
      onCancel?.()
      return
    }
    if (state) return
    const id = ++gen.current
    msg('')
    count(0)
    set('wait')
    lock(true)
    let stream: MediaStream | undefined
    document.querySelectorAll('audio').forEach((a) => a.pause())
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (gen.current !== id) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const r = new MediaRecorder(stream),
        chunks: Blob[] = []
      rec.current = r
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      r.onerror = () => {
        if (gen.current !== id) return
        gen.current++
        end()
        set('')
        lock(false)
        msg(ui("Recording stopped. You can retry or keep typing."))
        onError?.()
      }
      r.onstop = async () => {
        if (gen.current !== id) return
        end()
        set('saving')
        try {
          const ready = await makeWav(new Blob(chunks, { type: r.mimeType || chunks[0]?.type }), max)
          if (gen.current === id) change(ready)
          else URL.revokeObjectURL(ready.url)
        } catch {
          if (gen.current === id) {
            msg(ui("Couldn’t read this recording. Try again for at least a second or use text."))
            onError?.()
          }
        } finally {
          if (gen.current === id) {
            set('')
            lock(false)
          }
        }
      }
      r.start()
      set('on')
      const t = Date.now()
      if (autoStop) {
        const meter = host.current?.closest('.liveNarrow')?.querySelector<HTMLCanvasElement>('.coil-listen')
        silence.current = stopAfterPause(stream, end, shortTurn, meter ?? null)
      }
      interval.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - t) / 1000)
        count(elapsed)
        if (elapsed >= max) end()
      }, 200)
    } catch {
      stream?.getTracks().forEach((t) => t.stop())
      if (id === gen.current) {
        end()
        msg(ui("Microphone unavailable. Retry or use the text field. Your work is still here."))
        lock(false)
        set('')
        onError?.()
      }
    }
  }
  return (
    <div ref={host} className="recorder" data-recording={state === 'on' || state === 'wait' ? 'true' : undefined}>
      {clip && <Voice clip={clip} name={student ? ui("your explanation") : ui("teacher recording")} />}
      <div className="line wrap">
        <button
          type="button"
          className={'outline ' + (state === 'on' ? 'stop' : '')}
          onClick={start}
          disabled={state === 'saving'}
        >
          {state === 'on' ? <Square fill="currentColor" /> : clip ? <RotateCcw /> : <Mic />}
          {state === 'on'
            ? ui("Stop recording") + ' ' + clock(sec)
            : state === 'wait'
              ? ui("Cancel microphone request")
              : state === 'saving'
                ? ui("Processing…")
                : clip
                  ? ui("Record again")
                  : student
                    ? recordLabel ?? ui("Record explanation")
                    : ui("Record reply")}
        </button>
        {!state && clip && (
          <button type="button" className="textBtn danger" onClick={() => change(undefined)}>
            <Trash2 />
            {ui("Remove audio")}</button>
        )}
        {!state && !clip && <small>{ui("Up to")} {max} {ui("seconds")}</small>}
        {state === 'on' && autoStop && silence.current && <small>{ui("Pause to finish or tap Stop.")}</small>}
      </div>
      {err && (
        <p role="alert" className="error">
          {err}
        </p>
      )}
    </div>
  )
}
export type Saved = {
  question?: string
  description?: string
  savedAt?: number
  id: string
  title: string
  lang: string
  body: string
  blob?: Blob
  bars?: number[]
  duration?: number
}
export async function shelf(fn?: (s: IDBObjectStore) => void): Promise<Saved[]> {
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const req = indexedDB.open('phirse-library', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('clips', { keyPath: 'id' })
    req.onsuccess = () => ok(req.result)
    req.onerror = () => no(req.error)
  })
  return new Promise((ok, no) => {
    const tx = db.transaction('clips', fn ? 'readwrite' : 'readonly'),
      s = tx.objectStore('clips')
    if (fn) fn(s)
    const q = s.getAll()
    tx.oncomplete = () => {
      db.close()
      ok(q.result.reverse())
    }
    tx.onabort = tx.onerror = () => {
      db.close()
      no(tx.error)
    }
  })
}

export function SavedVoice({ row }: { row: Saved }) {
  const [src, set] = useState('')
  useEffect(() => {
    const link = URL.createObjectURL(row.blob!)
    set(link)
    return () => URL.revokeObjectURL(link)
  }, [row])
  return src ? (
    <Voice clip={{ url: src, duration: row.duration!, bars: row.bars! }} name="saved reply" />
  ) : null
}
