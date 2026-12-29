'use client'
import { suggestion } from '../suggestions'
import { ui, preference } from '../locale'
import { pendingTurn, type Turn } from '../dialogue'
import { FollowUp, Transcript } from '../class/dialogue'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import {
  LibraryBig,
  Check,
  CheckCheck,
  GraduationCap,
  PencilLine,
  UsersRound,
  MessageSquareText,
  Plus,
  CircleHelp,
  Volume2,
  AudioLines,
  Info,
  X,
  Trash2,
  Send,
  ChevronDown,
  ClipboardList,
  FolderOpen,
  Bookmark,
  ShieldCheck,
  TriangleAlert,
  CheckCircle2,
  Layers3,
} from 'lucide-react'
import { Brand } from '../home'
import { VoiceLanguage, preferredLanguage, useInterfaceLanguage } from '../class/voice-language'
import { languages, type Language, replyLanguages as langOptions } from '../languages'
import { EditableName } from '../class/editable-name'
import { InputModes, Picks, SpokenStep } from '../class/speech'
import { Resonance } from '../class/resonance'
import { heardNumbers } from '../class/voice'
import { exampleProblem, rankReplies } from '../replies'
import { Voice, Recorder, SavedVoice, shelf, type Saved, type Clip } from '../audio'
import { type Topic, base, grade } from '../math'
import data from '../examples.json'
import { cueFor, type Timing } from '../timing'
import { shouldClarify } from '../evidence'
import { ArrowLeftRight, Divide, CircleSlash, MessageCircleQuestion } from 'lucide-react'

type Entry = {
  id: string
  name: string
  answer: string
  text: string
  language?: Language
  en?: string
  quote: string
  suggestion: string
  url?: string
  duration?: number
  bars?: number[]
  mine?: boolean
  dialogue?: Turn[]
  method?: string
  correct?: boolean
  guarded?: boolean
  cue?: number[]
}
type Note = { match?: boolean; body: string; lang: string; clip?: Clip }
type Post = { group: string; note: Note; delivered: Note }
type Mode = 'review' | 'respond' | 'preview' | 'student'
const instructions = ['Review answers', 'Group replies', 'Student preview']
const modes: Mode[] = ['review', 'respond', 'preview']
const subtext = 'Record one explanation or edit the draft for these learners.'
const make = (k: Topic): Note => ({ body: k.body, lang: 'English', match: !!k.body })
function forStudent(note: Note, topic: string, entry: Entry): Note {
  if (!note.match) return note
  const lang = languages[entry.language ?? 'en'][1]
  return { lang, body: suggestion(topic, lang) }
}
const initialNotes = () => Object.fromEntries(base.map((k) => [k.id, make(k)])) as Record<string, Note>
// Apply the same clarification guard to historical results as to new answers.
const synth = (data as Entry[]).map(entry => shouldClarify(entry.text, entry.suggestion)
  ? { ...entry, guarded: true, suggestion: 'ask', quote: '', cue: undefined }
  : entry)
const samples = synth.filter((e, i) => synth.findIndex(a => a.language === e.language) === i)
function Avatar({ i }: { i: number }) {
  const c = i % 6
  const hair = ['#372546', '#303049', '#352246', '#352842', '#4e2b36', '#332345'][c]
  const skin = ['#d88961', '#c47953', '#f1aa78', '#9e5335', '#ed9e6e', '#d1945f'][c]
  const shirt = ['#c64339', '#304175', '#195945', '#efaa46', '#7841a4', '#334679'][c]
  return (
    <svg className="avatar" viewBox="0 0 60 60" aria-hidden="true">
      <rect
        width="60"
        height="60"
        fill={['#ffd7b2', '#cbd7ff', '#b3e7d5', '#ffe092', '#f3c6e5', '#d9d5fc'][c]}
      />
      <g fill={hair}>
        {c === 0 && (
          <>
            <circle cx="32" cy="13" r="10" />
            <ellipse cx="30" cy="31" rx="17" ry="20" />
          </>
        )}
        {c === 2 && <path d="M9 52q5-9 5-22Q13 9 29 9q18-1 18 22t5 21" />}
        {c === 4 && (
          <>
            <circle cx="16" cy="33" r="10" />
            <circle cx="44" cy="33" r="10" />
            <circle cx="30" cy="25" r="17" />
          </>
        )}
        <ellipse cx="30" cy="26" rx="15.7" ry="17" />
      </g>
      <path d="M7 62q4-16 23-16t23 16" fill={shirt} />
      <path d="M25 39h10v9q-5 7-10 0" fill={skin} />
      <g fill={skin}>
        <ellipse cx="16" cy="32" rx="3.6" ry="4" />
        <ellipse cx="44" cy="32" rx="3.6" ry="4" />
        <rect x="16.5" y="16" width="27" height="29" rx="13" />
      </g>
      <path
        d={
          c === 1 || c === 3 || c === 5
            ? 'M15 30Q9 16 18 15Q15 8 25 10Q31 4 36 11Q47 7 46 17Q51 19 44 31L40 20Q29 25 20 21Z'
            : c === 2
              ? 'M15 34Q10 9 29 11Q50 12 44 33Q40 24 37 20Q25 28 17 27Z'
              : 'M15 31Q11 13 30 12Q46 12 45 31Q39 29 32 19Q29 24 15 28Z'
        }
        fill={hair}
      />
      <g fill="none" stroke="#382132" strokeWidth="1.45" strokeLinecap="round">
        <path d="M22 28q2-1 4 0m8 0q2-1 4 0M27 38q3 2.6 6 0" />
        <path d="M30 32l-1 3h1.5" stroke="#723b35" strokeWidth="1" />
        {(c === 1 || c === 4) && (
          <>
            <circle cx="23.7" cy="32.5" r="5.2" />
            <circle cx="36.3" cy="32.5" r="5.2" />
            <path d="M29 32h2" />
          </>
        )}
      </g>
      <g fill="#27172a">
        <ellipse cx="24" cy="32" rx="1.3" ry="1.9" />
        <ellipse cx="36" cy="32" rx="1.3" ry="1.9" />
      </g>
    </svg>
  )
}
function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogBody">
        <div className="line spread">
          <h2>{title}</h2>
          <button aria-label={ui("Close")} className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
async function sarvam(x: Blob | { answer: string; text: string; language?: Language; turns?: Turn[] }) {
  const res = await fetch('/api/sarvam', {
    method: 'POST',
    headers: {
      'Content-Type': x instanceof Blob ? 'audio/wav' : 'application/json',
      'X-PhirSe': '1',
      ...(x instanceof Blob ? { 'X-PhirSe-Turn': 'explain', 'X-PhirSe-Language': preferredLanguage() } : {}),
    },
    body: x instanceof Blob ? x : JSON.stringify(x),
    signal: AbortSignal.timeout(35000),
  })
  let r: any
  try {
    r = await res.json()
  } catch {
    throw Error(ui("Service unavailable. Try again or use manual review."))
  }
  if (!res.ok || r.error) throw Error(r.error || ui("Please try again."))
  return r
}
function Highlight({ s, q }: { s: string; q: string }) {
  let i = q ? s.indexOf(q) : -1
  return i < 0 ? (
    <>{s}</>
  ) : (
    <>
      {s.slice(0, i)}
      <mark>{q}</mark>
      {s.slice(i + q.length)}
    </>
  )
}
function Retry({
  value,
  set,
}: {
  value?: { input: string; code: string }
  set: (x: { input: string; code: string }) => void
}) {
  const result = value && (
    <p role="status" className={value.code === 'yes' ? 'ok' : 'error'}>
      {value.code === 'yes'
        ? ui("Answered correctly on retry. Both 0 and 7 work.")
        : value.code === 'more'
          ? ui("That root works. Check for another one.")
          : value.code === 'wrong'
            ? ui("Substitute each value. Do both sides agree?")
            : ui("Enter numbers separated by commas.")}
    </p>
  )
  return (
    <div className="retry sampleStep liveNarrow">
      <h3>{ui("Try a new question")}</h3>
      <div className="formula">y² = 7y</div>
      <SpokenStep
        retry
        busy={false}
        sample={{ input: value?.input, result }}
        commit={(input) => set({ input, code: grade(input, 7) })}
      />
    </div>
  )
}

function ReplyDraft({ body, change, paused }: {
  body: string
  change: (body: string) => void
  paused: boolean
}) {
  const [editing, edit] = useState(false)
  return editing ? (
    <textarea
      aria-label={ui("Group reply")}
      rows={4}
      autoFocus
      value={body}
      id="msg"
      maxLength={720}
      onChange={(e) => change(e.target.value)}
      placeholder={ui("Write an explanation or record your own.")}
    />
  ) : (
    <div className="sampleDraft">
      {body && <p>{body}</p>}
      <button className="textBtn" disabled={paused} onClick={() => edit(true)}>
        <PencilLine />
        {body ? ui("Edit reply") : ui("Add text")}
      </button>
    </div>
  )
}

export default function Classroom() {
  useInterfaceLanguage()
  const [audition, requestPlay] = useState(0)
  const [entries, rows] = useState<Entry[]>(synth),
    [at, focus] = useState(0),
    [mode, screen] = useState<Mode>('review')
  const [topics, setTopics] = useState(base),
    [choices, assign] = useState<Record<string, string>>({})
  const [newname, rename] = useState('')
  const [notes, editNotes] = useState<Record<string, Note>>(initialNotes),
    [pos, chooseGroup] = useState('')
  const [published, publish] = useState<Record<string, Post>>({}),
    [results, result] = useState<Record<string, { code: string; input: string }>>({})
  const [clips, setClips] = useState<Saved[]>([]),
    [modal, show] = useState(''),
    [saved, notice] = useState('')
  const [name, naming] = useState(''),
    [answer, write] = useState(''),
    [text, describe] = useState(''),
    [audio, setAudio] = useState<Clip>(),
    [consent, agree] = useState(false)
  const [locked, lock] = useState(false),
    [working, busy] = useState(''),
    [err, alert] = useState(''),
    [last, submitted] = useState('')
  const [typing, showFields] = useState(false)
  const [followups, remember] = useState<Record<string, string>>({})
  const [tabLang, language] = useState('All'),
    [timing, setTiming] = useState<Timing>()
  const item = entries[at] || entries[0]
  const groups = Array.from(new Set(entries.map((e) => choices[e.id])))
    .filter(Boolean)
    .map((id) => topics.find((t) => t.id === id)!)
  const group = groups.find((t) => t.id === pos) || groups[0],
    note = group ? notes[group.id] : null
  const count = entries.filter((e) => choices[e.id]).length,
    done = count === entries.length
  const paused = locked || !!working
  const get = (id: string) => topics.find((t) => t.id === id)
  const studentEntry = entries.find((x) => x.id === last)
  const active = mode === 'student' ? studentEntry : item
  const received = active ? published[active.id] : undefined
  const mainRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const current = document.querySelector<HTMLElement>('.rosterlist .active,.grouplist .active')
    if (current && current.parentElement) {
      const list = current.parentElement
      if (list.scrollWidth > list.clientWidth)
        list.scrollLeft =
          current.offsetLeft - list.offsetLeft - list.clientWidth / 2 + current.offsetWidth / 2
    }
  }, [at, mode, pos])
  const mapped = (id: string) => entries.filter((e) => choices[e.id] === id)
  const resetVoice = (next?: Clip) => {
    notice('')
    alert('')
    // Don't submit an old automatic transcript alongside a replacement take.
    if (next && !typing) {
      write('')
      describe('')
    }
    setTiming(undefined)
    if (audio?.url && audio.url !== next?.url) URL.revokeObjectURL(audio.url)
    setAudio(next)
  }
  const matching = note?.match
  const drafts = new Map<string, { body: string; names: string[] }>()
  if (matching) {
    for (const entry of mapped(group.id)) {
      const { lang, body } = forStudent(note, group.id, entry)
      const row = drafts.get(lang) ?? { body, names: [] }
      row.names.push(entry.name)
      drafts.set(lang, row)
    }
  }
  const versions = matching && (
    <div className="replyVersions">
      {[...drafts].map(([lang, row]) => (
        <div key={lang}>
          <strong>{lang} · {row.names.join(', ')}</strong>
          <p>{row.body}</p>
        </div>
      ))}
    </div>
  )
  const changeNote = (n: Partial<Note>) => {
    editNotes((p) => ({ ...p, [group.id]: { ...p[group.id], ...n } }))
    notice('')
    alert('')
  }
  useEffect(() => {
    shelf()
      .then(setClips)
      .catch(() => {})
  }, [])
  useEffect(() => {
    document.title =
      (mode === 'student' ? ui("Student practice") : ui(instructions[modes.indexOf(mode)])) + ' | Phir Se'
  }, [mode])
  function move(i: number, scroll = true) {
    requestPlay(0)
    focus(i)
    alert('')
    notice('')
    rename('')
    if (scroll)
      window.requestAnimationFrame(() => {
        if (
          window.innerWidth < 760 ||
          (document.querySelector('#workspace')?.getBoundingClientRect().top ?? 0) < 0
        )
          document.querySelector('#workspace')?.scrollIntoView({ block: 'start' })
        document.querySelector<HTMLElement>('#active-person')?.focus({ preventScroll: true })
      })
  }
  function go(m: Mode, i = 0) {
    if (paused) return
    move(i, false)
    screen(m)
    show('')
    notice('')
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 })
      mainRef.current?.focus({ preventScroll: true })
    })
  }
  async function storeNote() {
    alert('')
    notice('')
    if (!note || (!note.body.trim() && !note.clip))
      return alert(ui("Write a reply or record a voice note first."))
    const n = {
      title: group.title,
      question: exampleProblem,
      description: group.description,
      savedAt: Date.now(),
      lang: note.lang,
      id: Date.now().toString(),
      body: note.body,
      ...(note.clip ? { blob: note.clip.blob, bars: note.clip.bars, duration: note.clip.duration } : {}),
    }
    try {
      setClips(await shelf((s) => s.put(n)))
      notice(ui("Saved on this device. Open Library to reuse this reply."))
    } catch {
      alert(ui("This browser could not save the reply. You can still use it in this class."))
    }
  }
  async function removeSaved(id: string) {
    try {
      setClips(await shelf((s) => s.delete(id)))
      notice(ui("Deleted from this device."))
    } catch {
      alert(ui("This browser did not allow deletion."))
    }
  }
  async function transcribe() {
    if (!audio?.blob) return
    if (!consent) return alert(ui("Allow Sarvam processing below, or type your explanation instead."))
    if (
      text.trim() &&
      !window.confirm(ui("Replace the written explanation with a transcript if transcription succeeds?"))
    )
      return
    busy('audio')
    alert('')
    try {
      const d = await sarvam(audio.blob)
      setTiming(d)
      describe(d.text)
      // Mirror the live classroom. Keep a learner's explicit edits and never
      // fill the answer from the answer key or the diagnosis.
      const number = typeof d.answer === 'string' ? d.answer : ''
      if (!typing || !answer.trim()) write(number)
      if ((!typing || !answer.trim()) && !number && !heardNumbers(d.text).length) showFields(true)
      notice(ui("Check the transcript before submitting. You can edit any word."))
    } catch (ex) {
      showFields(true)
      alert(ex instanceof Error ? ex.message : ui("Transcription failed. Type or try again."))
    } finally {
      busy('')
    }
  }
  async function add(manual = false) {
    const code = grade(answer, 3)
    alert('')
    notice('')
    if (code === 'format') {
      showFields(true)
      alert(ui("Enter a number, or separate multiple values with commas."))
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>('#answer')?.focus())
      return
    }
    if (!text.trim() && !manual) return alert(ui("Type your method or transcribe a recording first."))
    if (!consent && !manual) return alert(ui("Allow Sarvam processing or choose manual review."))
    if (!text.trim() && !audio) return alert(ui("Add your reasoning. If you’re unsure, say so."))
    if (text.length > 480) return alert(ui("Shorten your explanation to 480 characters."))
    let probe: Turn | undefined
    let label = 'ask',
      quote = '',
      guarded = false
    if (!manual) {
      busy('text')
      try {
        const d = await sarvam({ answer, text, language: preference() })
        probe = d.probe
        label = d.label
        guarded = d.check === 'uncertain'
        quote = d.quote || ''
      } catch (e) {
        alert(e instanceof Error ? e.message : ui("Analysis unavailable. Retry or use manual review."))
        return
      } finally {
        busy('')
      }
    }
    if (
      (code === 'more' && !answer.includes('3')) ||
      (label === 'correct' && code !== 'yes') ||
      (code === 'yes' && label !== 'correct') ||
      code === 'wrong'
    ) {
      label = 'ask'
      quote = ''
    }
    const id = 'mine-' + Date.now()
    const next: Entry = {
      id,
      language: preferredLanguage(),
      name: name.trim() || 'Guest ' + (entries.length - synth.length + 1),
      answer: answer.trim(),
      text: text.trim(),
      suggestion: label,
      dialogue: label === 'ask' && probe ? [probe] : undefined,
      quote,
      guarded,
      cue: audio ? cueFor(timing, text.trim(), quote, audio.duration) : undefined,
      mine: true,
      method: manual ? ui("Manual review") : ui("Live Sarvam"),
      correct: code === 'yes',
      ...(audio || {}),
    }
    rows((v) => [...v, next])
    submitted(id)
    showFields(false)
    setTiming(undefined)
    setAudio(undefined)
    describe('')
    write('')
    naming('')
    agree(false)
  }
  async function clarify(entry: Entry, reply: string, consent: boolean) {
    const pending = pendingTurn(entry.dialogue)
    if (!pending || paused) return
    const turns = entry.dialogue!.map(turn => turn === pending ? { ...turn, reply } : turn)
    let suggestion = 'ask', quote = ''
    busy('clarify')
    try {
      if (consent) {
        const res = await sarvam({ answer: entry.answer, text: entry.text,
          language: preference() ?? pending.language, turns })
        if (res.probe) turns.push(res.probe)
        else if (res.label !== 'ask' && (res.label === 'correct'
          ? entry.correct : grade(entry.answer, 3) === 'more' && entry.answer.includes('3'))) {
          suggestion = res.label
          quote = res.quote
        }
      }
    } catch {
      alert(ui("Your teacher will review your steps manually."))
    } finally {
      rows(list => list.map(e => e.id === entry.id
        ? { ...e, dialogue: turns, suggestion, quote, cue: undefined, guarded: false } : e))
      busy('')
    }
  }
  function send() {
    const updates: Record<string, Post> = {}
    for (const entry of mapped(group.id)) {
      const draft = notes[group.id]
      updates[entry.id] = { group: group.id, note: draft, delivered: forStudent(draft, group.id, entry) }
    }
    publish((p) => ({ ...p, ...updates }))
    show('')
    const next = groups.find(
      (g) =>
        g.id !== group.id &&
        mapped(g.id).some(
          (e) => published[e.id]?.group !== g.id || published[e.id]?.note !== notes[g.id],
        ),
    )
    if (next) {
      chooseGroup(next.id)
      window.scrollTo({ top: 0 })
      notice(
        ui("Reply sent to") + ' ' +
          mapped(group.id)
            .map((x) => x.name)
            .join(', ') +
          '.',
      )
      alert('')
    } else go('preview', 0)
  }
  function drop() {
    if (item.url && item.mine) URL.revokeObjectURL(item.url)
    rows(entries.filter((e) => e.id !== item.id))
    if (last === item.id) submitted('')
    const id = item.id
    const clear = <T,>(obj: Record<string, T>) => {
      const c = { ...obj }
      delete c[id]
      return c
    }
    publish(clear(published))
    assign(clear(choices))
    result(clear(results))
    remember(clear(followups))
    go('review', Math.max(0, at - 1))
  }
  const open = (s: string) => {
    alert('')
    notice('')
    language('All')
    show(s)
  }
  const close = () => {
    show('')
    alert('')
    notice('')
  }
  const previewing = mode === 'preview'
  const smallFeedback = (
    <>
      {err && (
        <div role="alert" className="error">
          {err}
        </div>
      )}
      <div role="status" className="status">
        {saved}
      </div>
    </>
  )
  const roster = (
    <aside className="panel roster">
      <label className="smallSwitch">
        <UsersRound />
        <span>{ui("Learner")}</span>
        <select
          value={item.id}
          onChange={(e) =>
            move(
              entries.findIndex((person) => person.id === e.target.value),
              false,
            )
          }
        >
          {entries.map((e) => (
            <option value={e.id} key={e.id}>
              {e.name} · {published[e.id] ? ui("Reply ready") : ui("Waiting")}
            </option>
          ))}
        </select>
        <ChevronDown />
      </label>
      <div className="line spread listhead">
        <h2>{entries.length === 1 ? ui("Answer") : ui("Answers")}</h2>
        <span className="total">{entries.length}</span>
      </div>
      <div className="rosterlist">
        {entries.map((e, i) => (
          <button
            key={e.id}
            disabled={paused}
            onClick={() => move(i)}
            className={'person ' + (i === at ? 'active' : '')}
            aria-pressed={i === at}
          >
            <Avatar i={i} />
            <span>
              <strong>{e.name}</strong>
              <small>
                {previewing
                  ? published[e.id]
                    ? ui("Reply ready")
                    : ui("Waiting")
                  : choices[e.id]
                    ? ui(get(choices[e.id])?.tag ?? '')
                    : 'x = ' + e.answer}
              </small>
            </span>
            {(previewing ? published[e.id] : choices[e.id]) ? (
              <CheckCircle2 className="accepted" />
            ) : i === at ? (
              <AudioLines />
            ) : e.url ? (
              <Volume2 />
            ) : (
              <PencilLine />
            )}
          </button>
        ))}
      </div>
      <div className="asideBottom">
        <button
          className="textBtn"
          disabled={paused}
          onClick={() => {
            submitted('')
            go('student')
          }}
        >
          <Plus />
          {ui("Add an answer")}</button>
      </div>
    </aside>
  )
  const learnerReply = active && (
    <section className="panel desk">
      <div className="line studenthead">
        <Avatar i={entries.indexOf(active)} />
        <div>
          <h2 id="active-person" tabIndex={-1}>
            {active.name}{ui("’s feedback")}</h2>
          <small>{ui("Answer")} · x = {active.answer}</small>
        </div>
      </div>
      {!received && mode === 'student' && active.dialogue && pendingTurn(active.dialogue) ? (
        <div className="sampleStep liveNarrow">
          <FollowUp sample turns={active.dialogue} busy={paused} commit={(text, consent) => clarify(active, text, consent)} />
        </div>
      ) : received ? (
        <>
          <div className="message">
            <div className="line">
              <MessageSquareText />
              <b>{received.group === 'ask' ? ui("Your teacher has a question") : ui("From your teacher")}</b>
              <small>{received.delivered.lang}</small>
            </div>
            {received.delivered.body && <p>{received.delivered.body}</p>}
            {received.delivered.clip && <Voice clip={received.delivered.clip} name={ui("teacher reply")} />}
          </div>
          {received.group === 'ask' ? (
            <div className="stack">
              {followups[active.id] ? (
                <div className="notice">
                  <Check />
                  {ui("Extra detail added. Review it in the teacher view.")}</div>
              ) : (
                <div className="sampleStep liveNarrow">
                  <SpokenStep
                    key={active.id}
                    sample={{}}
                    busy={false}
                    commit={(step) => {
                      const id = active.id
                      remember({ ...followups, [id]: step.trim() })
                      assign((p) => {
                        const a = { ...p }
                        delete a[id]
                        return a
                      })
                      go('review', entries.indexOf(active))
                      notice(ui("Follow-up added. Check which group fits now."))
                    }}
                  />
                </div>
              )}
            </div>
          ) : (
            <Retry
              key={active.id}
              value={results[active.id]}
              set={(v) => result((p) => ({ ...p, [active.id]: v }))}
            />
          )}
        </>
      ) : (
        <div className="notice">
          <Info />
          {ui("Your answer is in the teacher’s queue. Review it in this tab to send feedback.")}</div>
      )}
      <div className="line spread wrap">
        <button className="outline" disabled={paused} onClick={() => go('review', entries.indexOf(active))}>
          {ui("Review as teacher")}</button>
        {mode === 'student' && (
          <button
            className="textBtn"
            disabled={paused}
            onClick={() => {
              submitted('')
              alert('')
              notice('')
            }}
          >
            {ui("Try another answer")}</button>
        )}
        {mode === 'preview' && (
          <button className="textBtn" onClick={() => move((at + 1) % entries.length)}>
            {ui("Next learner")}</button>
        )}
      </div>
      {smallFeedback}
    </section>
  )

  const [changes, setChanges] = useState<Record<string, string>>({})
  const [okFlag, resolveFlag] = useState<Record<string, boolean>>({})

  const proposed = (e: Entry) => changes[e.id] || choices[e.id] || e.suggestion
  const type = proposed(item)
  const bucket = (id: string) => entries.filter((e) => proposed(e) === id)
  const unresolved = (e: Entry) => shouldClarify(e.dialogue?.at(-1)?.reply ?? e.text, e.suggestion)
  const flag = (e: Entry) =>
    unresolved(e) &&
    !okFlag[e.id] &&
    !choices[e.id] &&
    proposed(e) === e.suggestion &&
    e.suggestion !== 'ask'
  const queue = Array.from(new Set(entries.map(proposed)))
  const section = get(type)!
  const peers = bucket(type)

  const held = peers.find(flag)
  const completed = peers.every((e) => choices[e.id] === type)
  const completeGroups = queue.filter((k) => bucket(k).every((e) => choices[e.id] === k)).length
  const order = (e: Entry) => entries.findIndex((x) => x.id === e.id)
  const switchTo = (e: Entry) => {
    close()
    move(order(e), true)
  }
  function moveHere(k: string) {
    if (k === type) {
      close()
      return
    }
    setChanges({ ...changes, [item.id]: k })
    assign((old) => {
      const next = { ...old }
      delete next[item.id]
      return next
    })
    resolveFlag((old) => ({ ...old, [item.id]: false }))
    close()
    if (window.innerWidth < 760)
      document.querySelector('.listenHeading')?.scrollIntoView({ block: 'start' })
    notice(ui("Moved") + ' ' + item.name + ' ' + ui("to") + ' ' + (get(k)?.title || newname.trim()) + '.')
  }
  function approve() {
    if (held) {
      switchTo(held)
      return
    }
    const next = { ...choices }
    peers.forEach((e) => {
      next[e.id] = type
    })
    assign(next)
    const pending = entries.find((e) => !next[e.id])
    if (pending) {
      switchTo(pending)
      notice(section.title + ' ' + ui("approved."))
    } else {
      const waiting = queue.find((id) =>
        bucket(id).some((e) => published[e.id]?.group !== id || published[e.id]?.note !== notes[id]),
      )
      chooseGroup(waiting || type)
      go('respond')
    }
  }
  function newGroup() {
    const title = newname.trim()
    if (!title) return alert(ui("Enter a name for this group."))
    const old = topics.find((t) => t.title.toLowerCase() === title.toLowerCase())
    const k = old?.id || 'custom-' + Date.now()
    if (!old) {
      const g = { id: k, title, description: 'Teacher-created group', tag: title, body: '' }
      setTopics((ts) => [...ts, g])
      editNotes((n) => ({ ...n, [k]: make(g) }))
    }
    moveHere(k)
    rename('')
  }
  const groupTitle = (id: string) => {
    const name = get(id)?.title ?? ''
    return id.startsWith('custom-') ? name : ui(name)
  }
  const glyph = (id: string) =>
    id === 'divide' ? (
      <Divide />
    ) : id === 'reject' ? (
      <CircleSlash />
    ) : id === 'ask' ? (
      <MessageCircleQuestion />
    ) : id === 'correct' ? (
      <CheckCircle2 />
    ) : (
      <Layers3 />
    )
  const memberList = (
    <div className="directory">
      {queue.map((k) => {
        const members = bucket(k),
          approved = members.every((e) => choices[e.id] === k)
        return (
          <section key={k} className={'directoryBlock ' + (k === type ? 'opened' : '')}>
            <button className="directoryTitle" onClick={() => switchTo(members[0])}>
              <span className={'sign ' + k}>{glyph(k)}</span>
              <b>{groupTitle(k)}</b>
              {approved ? <CheckCircle2 className="accepted" /> : <span>{members.length}</span>}
            </button>
            {members.map((e) => (
              <button
                key={e.id}
                className={'rowName ' + (e.id === item.id ? 'reading' : '')}
                aria-pressed={e.id === item.id}
                onClick={() => switchTo(e)}
              >
                <Avatar i={order(e)} />
                <span>{e.name}{e.language && <small className="rosterLanguage">{languages[e.language][1]}</small>}</span>
                {flag(e) ? (
                  <span className="warning" title={ui("Check this explanation")}>
                    <TriangleAlert />
                    <span className="sr">{ui("Check this explanation")}</span>
                  </span>
                ) : choices[e.id] ? (
                  <Check className="accepted" />
                ) : e.url ? (
                  <small>{'0:' + String(Math.ceil(e.duration || 0)).padStart(2, '0')}</small>
                ) : (
                  <PencilLine />
                )}
              </button>
            ))}
          </section>
        )
      })}
    </div>
  )
  const reviewPage = (
    <div className="deskSplit" id="workspace" tabIndex={-1}>
      <aside className="queuePane">
        <div className="queueHead">
          <h2>{ui("Answer groups")}</h2>
          <span>{entries.length} {ui("learners")}</span>
        </div>
        {memberList}
        <button
          className="addAnswer"
          onClick={() => {
            submitted('')
            go('student')
          }}
        >
          <Plus /> {ui("Add an answer")}</button>
      </aside>
      <section className="workPane">
        <button className="phonePicker" onClick={() => open('queue')}>
          <UsersRound />
          {queue.length} {ui("groups,")} {entries.length} {ui("learners")}<ChevronDown />
        </button>
        <div className="sampleVoices" role="group" aria-label={ui("Demo voice")}>
          {samples.map(e => (
            <button key={e.id} disabled={paused} aria-pressed={!item.mine && item.language === e.language}
              aria-label={ui("Play") + ' ' + languages[e.language!][1]}
              onClick={() => {
                move(order(e), false)
                requestPlay(audition + 1)
              }}>
              <Volume2 aria-hidden />{e.language === 'hi' ? 'Hinglish' : languages[e.language!][1]}
            </button>
          ))}
        </div>
        <div className="line spread listenHeading">
          <div className="who line">
            <Avatar i={at} />
            <div>
              <h2 id="active-person" tabIndex={-1}>
                {item.name}
              </h2>
              <div className="whoDetails">
                {item.mine ? item.method : <>
                  {item.language === 'hi' ? 'Hinglish' : languages[item.language ?? 'hi'][1]} · {ui("Demo voice")}
                </>}
                <span>
                  {ui("Answered")} <b>x = {item.answer}</b>
                </span>
              </div>
            </div>
          </div>
          <div className="line moveTools">
            <button className="outline" onClick={() => open('move')}>
              <ArrowLeftRight />
              <span>
                {ui("Move")}<span> {ui("learner")}</span>
              </span>
            </button>
            {item.mine && (
              <button
                title={ui("Delete answer")}
                aria-label={ui("Delete answer")}
                className="icon danger"
                onClick={() => open('delete')}
              >
                <Trash2 />
              </button>
            )}
          </div>
        </div>
        <div className="recordDetail">
          {item.url && (
            <Voice
              key={item.id + '-' + audition}
              automatic={audition > 0}
              clip={item as Clip}
              name={item.name + ui("’s explanation")}
              cue={item.cue}
            />
          )}
          <div className="transcript">
            <div className="line spread">
              <h3>{item.url ? (item.text ? ui("Transcript") : ui("Voice note")) : ui("Written explanation")}</h3>
              {item.quote && <span className="keyWords">{ui("Words Sarvam picked")}</span>}
            </div>
            {item.text ? (
              <p className="original" lang={item.language === 'od' ? 'or' : item.language}>
                <Highlight s={item.text} q={item.dialogue?.length ? '' : item.quote} />
              </p>
            ) : (
              <p>{ui("Listen to the recording to review this answer.")}</p>
            )}
            {item.en && <p className="meaning">{ui(item.en)}</p>}
            {item.mine && (
              <small>
                {item.correct ? ui("Both roots are present.") : ui("The answer is incomplete or incorrect.")}{' '}
                {ui("Check the reasoning separately.")}</small>
            )}
            <Transcript turns={item.dialogue} quote={item.quote} />
            {followups[item.id] && (
              <p className="extra">
                <b>{ui("Follow-up")}</b> {followups[item.id]}
              </p>
            )}
          </div>
          {item.guarded && (
            <p className="extra">{ui("This may describe an intention. Confirm which step the learner took.")}</p>
          )}
          {flag(item) && (
            <div className="hold">
              <b>
                <TriangleAlert />
                {ui("Check the change of method")}</b>
              <p>{ui("Did the learner divide by x or only consider it? Listen to what they did next.")}</p>
              <div className="line wrap">
                <button className="outline" onClick={() => moveHere('ask')}>
                  {ui("Ask a follow-up")}</button>
                <button className="textBtn" onClick={() => resolveFlag({ ...okFlag, [item.id]: true })}>
                  {ui("Keep in group")}</button>
              </div>
            </div>
          )}
        </div>
        <div className="decision">
          <div className="reason">
            <div className={'sign ' + type}>{glyph(type)}</div>
            <div>
              <h3>{groupTitle(type)}</h3>
              <p>{ui(section.description)}</p>
            </div>
            <button className="reasonEdit" aria-label={ui("Change group")} onClick={() => open('move')}>
              <PencilLine />
            </button>
          </div>
          <div className="line spread whoElse">
            <div className="line memberBubbles">
              <div className="stacked">
                {peers.slice(0, 5).map((e) => (
                  <button
                    className={e.id === item.id ? 'same' : ''}
                    key={e.id}
                    onClick={() => switchTo(e)}
                    aria-label={ui("Listen to") + ' ' + e.name}
                  >
                    <Avatar i={order(e)} />
                  </button>
                ))}
              </div>
              <small>
                {peers.length <= 3 ? peers.map((e) => e.name).join(', ') : peers.length + ' ' + ui("learners")}
                {held && held !== item ? ' ' + ui("· Check") + ' ' + held.name + ' ' + ui("first") : ''}
              </small>
            </div>
            {held === item ? (
              <button className="outline" onClick={() => open('move')}>
                {ui("Choose another group")}</button>
            ) : (
              <button className="primary" onClick={approve}>
                {held ? (
                  <>
                    <TriangleAlert />
                    {ui("Review")} {held.name}
                  </>
                ) : completed && done ? (
                  <>
                    <MessageSquareText />
                    {ui("Open replies")}</>
                ) : completed ? (
                  <>
                    <Check />
                    {ui("Next group")}</>
                ) : (
                  <>
                    <Check />
                    {ui("Approve group (")}{peers.length})
                  </>
                )}
              </button>
            )}
          </div>
          {smallFeedback}
        </div>
      </section>
    </div>
  )
  const moveDialog = (
    <Dialog title={ui("Move") + ' ' + item.name} close={close}>
      <p>{ui("Choose the group that matches the learner’s steps. If you’re unsure, ask a follow-up.")}</p>
      <div className="moveList">
        {topics
          .filter((t) => t.id !== 'correct' || item.correct)
          .map((t) => (
            <button
              key={t.id}
              className={'moveChoice ' + (type === t.id ? 'sameChoice' : '')}
              onClick={() => moveHere(t.id)}
            >
              <span className={'sign ' + t.id}>{glyph(t.id)}</span>
              <span>
                <b>{groupTitle(t.id)}</b>
                <small>{ui(t.description)}</small>
              </span>
              {type === t.id && <Check />}
            </button>
          ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          newGroup()
        }}
      >
        <label htmlFor="newtopic">{ui("None of these? Name a new group")}</label>
        <input
          id="newtopic"
          value={newname}
          maxLength={54}
          onChange={(e) => rename(e.target.value)}
          placeholder={ui("Describe the mistake")}
        />
        {smallFeedback}
        <button className="primary">{ui("Create & move")}</button>
      </form>
    </Dialog>
  )

  return (
    <>
      <a href="#workspace" className="skip">
        {ui("Skip to classroom")}</a>

      <header>
        <div className="shell topbar">
          <Brand />
          <nav className="navline" aria-label={ui("Teacher workspace")}>
            {modes.map((m, j) => (
              <button
                key={m}
                className={m === mode ? 'now' : ''}
                aria-current={mode === m ? 'step' : undefined}
                onClick={() => go(m, m === 'respond' ? 0 : at)}
                disabled={paused || (j === 1 && !done) || (j === 2 && !Object.keys(published).length)}
              >
                {
                  [
                    <AudioLines key="review" />,
                    <MessageSquareText key="feedback" />,
                    <GraduationCap key="preview" />,
                  ][j]
                }
                {[ui("Review"), ui("Replies"), ui("Feedback")][j]}
              </button>
            ))}
          </nav>
          <div className="toolbar line">
            <button
              className="libbtn"
              disabled={paused}
              onClick={() => open('library')}
              aria-label={ui("Library")}
            >
              <LibraryBig />
              <span>{ui("Library")}</span>
            </button>
            <button
              className="icon"
              aria-label={ui("How it works")}
              title={ui("How it works")}
              disabled={paused}
              onClick={() => open('help')}
            >
              <CircleHelp />
            </button>
            <button
              className="switchRole"
              disabled={paused}
              onClick={() =>
                mode === 'student'
                  ? go(
                      'review',
                      Math.max(
                        0,
                        entries.findIndex((x) => x.id === last),
                      ),
                    )
                  : go('student')
              }
            >
              {mode === 'student' ? (
                <>
                  <ClipboardList />
                  {ui("Teacher view")}</>
              ) : (
                <>
                  <GraduationCap />
                  {ui("Try answering")}</>
              )}
            </button>
          </div>
        </div>
      </header>
      <main className="shell" ref={mainRef} tabIndex={-1}>
        <div className="liveBanner">
          <VoiceLanguage disabled={paused} />
          <a href="/class">
            <UsersRound size={18} />
            {ui("Start a live class")}</a>
        </div>
        <div className="titleLine">
          <div>
            <h1>
              {mode === 'student'
                ? ui("Student practice")
                : mode === 'respond'
                  ? ui("Group replies")
                  : mode === 'preview'
                    ? ui("Feedback")
                    : ui("Review answers")}
            </h1>
            <div className="problem">
              <span>{ui("Class 10 maths")}</span>
              <span>
                {ui("Find all real solutions to")} <b>x² = 3x</b>
              </span>
            </div>
          </div>
          {mode !== 'student' ? (
            <div className="meter">
              <div className="line spread">
                <span>{mode === 'review' ? ui("Groups approved") : ui("Replies delivered")}</span>
                <b>
                  {mode === 'review'
                    ? completeGroups + ' / ' + queue.length
                    : Object.keys(published).length + ' / ' + entries.length}
                </b>
              </div>
              <progress
                key={mode}
                aria-label={mode === 'review' ? ui("Groups approved") : ui("Replies delivered")}
                max={mode === 'review' ? queue.length : entries.length}
                value={mode === 'review' ? completeGroups : Object.keys(published).length}
              />
            </div>
          ) : (
            <span className="classType">
              <UsersRound />
              {ui("Demo class")}</span>
          )}
        </div>
        {mode === 'review' ? (
          reviewPage
        ) : mode === 'preview' ? (
          <div className="workspace">
            {roster}
            <div id="workspace" tabIndex={-1}>
              {learnerReply}
            </div>
          </div>
        ) : mode === 'respond' && note ? (
          <div className="workspace" id="workspace" tabIndex={-1}>
            <aside className="panel roster">
              <label className="smallSwitch">
                <Layers3 />
                <span>{ui("Group")}</span>
                <select
                  disabled={paused}
                  value={group.id}
                  onChange={(e) => {
                    chooseGroup(e.target.value)
                    notice('')
                    alert('')
                  }}
                >
                  {groups.map((g) => (
                    <option value={g.id} key={g.id}>
                      {groupTitle(g.id)} ({mapped(g.id).length})
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </label>
              <div className="line spread listhead">
                <h2>{ui("Groups")}</h2>
                <span className="total">{groups.length}</span>
              </div>
              <div className="grouplist">
                {groups.map((g) => (
                  <button
                    key={g.id}
                    className={'person ' + (g.id === group.id ? 'active' : '')}
                    disabled={paused}
                    aria-pressed={g.id === group.id}
                    onClick={() => {
                      chooseGroup(g.id)
                      notice('')
                      alert('')
                    }}
                  >
                    <UsersRound />
                    <span>
                      <strong>{groupTitle(g.id)}</strong>
                      <small>
                        {mapped(g.id)
                          .map((x) => x.name)
                          .join(', ')}
                      </small>
                    </span>
                    {mapped(g.id).every((e) => published[e.id]?.note === notes[g.id]) && (
                      <CheckCheck className="accepted" />
                    )}
                  </button>
                ))}
              </div>
              <div className="asideBottom">
                <button className="textBtn" disabled={paused} onClick={() => go('review')}>
                  <PencilLine />
                  {ui("Edit groups")}</button>
              </div>
            </aside>
            <section className="panel desk feedback" key={group.id}>
              <h2>{groupTitle(group.id)}</h2>
              <p>
                {group.id === 'ask' ? ui("Ask for the missing step before you suggest a method.") : ui(subtext)}
              </p>
              <div className="recipients">
                {mapped(group.id).map((e) => (
                  <button
                    className="chip"
                    key={e.id}
                    disabled={paused}
                    onClick={() => go('review', entries.indexOf(e))}
                    title={ui("Review") + ' ' + e.name + ' ' + ui("or move group")}
                  >
                    <Avatar i={entries.indexOf(e)} />
                    {e.name}
                    <PencilLine />
                  </button>
                ))}
              </div>
              <div className="line spread wrap">
                <strong>{ui("Group reply")}</strong>
                <label className="selectwrap">
                  <span className="sr">{ui("Reply language")}</span>
                  <select disabled={paused} value={matching ? 'match' : note.lang} onChange={(e) => {
                    const lang = e.target.value
                    if (lang === 'match') {
                      if (!note.clip && (!note.body || note.body === suggestion(group.id, note.lang)))
                        changeNote(make(group))
                      return
                    }
                    const generated = matching || note.body === suggestion(group.id, note.lang)
                    changeNote({ lang, match: false, ...(generated && lang !== 'Other' ? { body: suggestion(group.id, lang) } : {}) })
                  }}>
                    {group.body && <option value="match" disabled={!!note.clip || (!matching && !!note.body && note.body !== suggestion(group.id, note.lang))}>
                      {ui("Match learners")}
                    </option>}
                    {langOptions.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                  <ChevronDown />
                </label>
              </div>
              <Recorder clip={note.clip} change={(clip) => changeNote(matching
                ? { match: false, lang: languages[preferredLanguage()][1], clip, body: '' }
                : { clip })} lock={lock} />
              {matching ? <>
                {versions}
                <button className="textBtn" disabled={paused} onClick={() => {
                  const lang = languages[preferredLanguage()][1]
                  changeNote({ match: false, lang, body: suggestion(group.id, lang) })
                }}>
                  <PencilLine />{ui("Edit reply")}
                </button>
              </> : <ReplyDraft body={note.body} change={(body) => changeNote({ body })} paused={paused} />}
              <div className="line wrap tools">
                <button className="textBtn" disabled={paused} onClick={storeNote} hidden={matching}>
                  <Bookmark />
                  {ui("Save to library")}</button>
                <button className="textBtn" disabled={paused} onClick={() => open('library')}>
                  <FolderOpen />
                  {ui("Reuse a reply")}</button>
              </div>
              {smallFeedback}
              <div className="line spread actionrow">
                <small>{ui("Only the previews in this tab will change.")}</small>
                <button
                  className="primary"
                  disabled={paused}
                  onClick={() => {
                    if (!note.body.trim() && !note.clip) return alert(ui("Record or write a reply first."))
                    open('send')
                  }}
                >
                  <Send />
                  {ui("Preview & send")}</button>
              </div>
            </section>
          </div>
        ) : (
          <div id="workspace" tabIndex={-1} className="studentarea">
            {studentEntry ? (
              learnerReply
            ) : (
              <section className="panel desk practice">
                <h2>{ui("Explain your answer")}</h2>
                <InputModes typing={typing} disabled={paused || locked} switchTo={showFields} />
                <EditableName
                  label={ui("Nickname")}
                  placeholder={ui("Guest")}
                  maxLength={32}
                  value={name}
                  onChange={naming}
                  disabled={paused}
                />
                {!working && (!typing || audio) && (
                  <div className="practiceMic" data-ready={!audio && !locked && !typing}>
                    {!audio && !locked && !typing && <Resonance mode="ready" />}
                    <Recorder
                      student
                      clip={audio}
                      change={resetVoice}
                      lock={lock}
                      onError={() => showFields(true)}
                    />
                  </div>
                )}
                {typing ? (
                  <div className="practiceFields">
                    <label>
                      {ui("Answer to x² = 3x")}<input
                        id="answer"
                        placeholder={ui("Separate roots with commas")}
                        value={answer}
                        maxLength={50}
                        disabled={paused}
                        onChange={(e) => write(e.target.value)}
                      />
                    </label>
                    {text && timing && <Picks text={timing.text} value={answer} write={write} />}
                    <label htmlFor="explanation">{ui("How did you get there?")}</label>
                    <textarea
                      id="explanation"
                      rows={3}
                      maxLength={480}
                      placeholder={ui("Write your steps here.")}
                      value={text}
                      disabled={!!working}
                      onChange={(e) => describe(e.target.value)}
                    />
                  </div>
                ) : (
                  <div className="practiceReview">
                    {text && (
                      <>
                        <p>{text}</p>
                        {!answer && <Picks text={text} value={answer} write={write} />}
                        {answer ? <strong role="status">{ui("Answer ·")} {answer}</strong> : (
                          <small role="status">{ui("Tap the numbers you meant, try again or type your answer.")}</small>
                        )}
                      </>
                    )}
                    {text && <button
                      className="textBtn"
                      disabled={paused}
                      onClick={() => {
                        showFields(true)
                        requestAnimationFrame(() => document.querySelector<HTMLInputElement>('#answer')?.focus())
                      }}
                    >
                      <PencilLine />{ui("Edit")}</button>}
                  </div>
                )}
                <label className="consent">
                  <input
                    type="checkbox"
                    checked={consent}
                    disabled={!!working}
                    onChange={(e) => {
                      agree(e.target.checked)
                      alert('')
                    }}
                  />
                  <span>
                    {ui("Allow Sarvam to process this explanation. Transcribing sends audio. Analysis sends the answer and edited text. Use a made-up example without personal details.")}</span>
                </label>
                {audio && (!timing || typing) && (
                  <button disabled={paused} className={text ? "outline" : "primary"} onClick={transcribe}>
                    <AudioLines />
                    {working === 'audio' ? ui("Transcribing…") : ui("Transcribe & edit")}
                  </button>
                )}
                {smallFeedback}
                {(typing || audio || text) && <div className="line spread actionrow wrap">
                  <button disabled={paused} className="textBtn" onClick={() => add(true)}>
                    {ui("Use manual review")}</button>
                  {(typing || text) && <button disabled={paused || (!typing && !answer)} onClick={() => add()} className="primary">
                    <Send />
                    {working === 'text' ? ui("Analysing…") : ui("Analyse with Sarvam")}
                  </button>}
                </div>}
                <small>
                  {ui("Manual review keeps audio and text in this tab. Open Teacher view to see your answer.")}</small>
              </section>
            )}
          </div>
        )}
      </main>
      <footer className="shell line spread wrap">
        <span>{ui("Demo · Synthetic recordings")}</span>
        <button onClick={() => open('help')} className="textBtn" disabled={paused}>
          <ShieldCheck />
          {ui("How this demo works")}</button>
      </footer>

      {modal === 'move' && moveDialog}
      {modal === 'queue' && (
        <Dialog title={ui("Answer groups")} close={close}>
          {memberList}
        </Dialog>
      )}
      {modal === 'library' && (
        <Dialog title={ui("Reply library")} close={close}>
          <p>
            {ui("Replies you save stay in this browser on this device. Delete a saved clip here to remove it from the library.")}</p>
          {clips.length > 0 ? (
            <>
              <label className="selectwrap">
                <span className="sr">{ui("Filter by language")}</span>
                <select value={tabLang} onChange={(e) => language(e.target.value)}>
                  {['All', ...langOptions].map((l) => (
                    <option key={l} value={l}>
                      {l === 'All' ? ui("All languages") : l}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </label>
              {clips.filter((c) => tabLang === 'All' || c.lang === tabLang).length === 0 && (
                <p>{ui("No replies in this language.")}</p>
              )}
              {(mode === 'respond' && group
                ? rankReplies(clips, { question: exampleProblem, title: group.title, description: group.description }, note ? [note.lang] : [])
                  .map(r => r.item) : clips)
                .filter((c) => tabLang === 'All' || c.lang === tabLang)
                .map((c) => (
                  <article className="saved" key={c.id}>
                    <h3>{c.title}</h3>
                    <small>{c.lang} · {c.question || ui("Original question unavailable")}</small>
                    <p>{c.body}</p>
                    {c.blob && <SavedVoice row={c} />}
                    <div className="line spread">
                      <button
                        className="icon danger"
                        aria-label={ui("Delete saved reply for") + ' ' + c.title}
                        onClick={() => {
                          if (window.confirm(ui("Delete this copy from the library?"))) removeSaved(c.id)
                        }}
                      >
                        <Trash2 />
                      </button>
                      {mode === 'respond' && (
                        <button
                          className="outline"
                          onClick={() => {
                            if (!window.confirm(ui("Replace this group’s draft with the saved reply?")))
                              return
                            changeNote({
                              match: false,
                              lang: c.lang,
                              body: c.body,
                              clip: c.blob
                                ? {
                                    blob: c.blob,
                                    bars: c.bars!,
                                    duration: c.duration!,
                                    url: URL.createObjectURL(c.blob),
                                  }
                                : undefined,
                            })
                            close()
                          }}
                        >
                          {ui("Use for")} {groupTitle(group.id)}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              {mode !== 'respond' && <small>{ui("Open Replies to use a saved reply.")}</small>}
            </>
          ) : (
            <div className="notice">
              <Bookmark />
              {ui("Review the answers, then save a group reply to reuse it here.")}</div>
          )}
          {smallFeedback}
        </Dialog>
      )}
      {modal === 'send' && note && (
        <Dialog title={ui("Confirm group reply")} close={close}>
          <p>
            {groupTitle(group.id)} · {matching ? ui('Match learners') : note.lang}
          </p>
          <div className="recipients">
            {mapped(group.id).map((e) => (
              <span key={e.id} className="chip">
                <Avatar i={entries.indexOf(e)} />
                {e.name}
              </span>
            ))}
          </div>
          <div className="message">
            {matching ? versions : note.body && <p>{note.body}</p>}
            {note.clip && <Voice clip={note.clip} name="group recording" />}
          </div>
          <small>
            {ui("This updates the student previews in this tab. Nobody outside the demo receives a message.")}</small>
          <div className="line spread">
            <button className="outline" onClick={close}>
              {ui("Edit")}</button>
            <button className="primary" onClick={send}>
              <Send />
              {ui("Send to")} {mapped(group.id).length} {mapped(group.id).length === 1 ? ui("learner") : ui("learners")}
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'help' && (
        <Dialog title={ui("How to use Phir Se")} close={close}>
          <p>
            <b>{ui("As a teacher,")}</b> {ui("listen to a sample from each suggested group. Play the highlighted phrase in its original context. Move a learner if the suggestion is wrong. Resolve any flagged answers before you approve the group.")}</p>
          <p>
            <b>{ui("Record one reply per group.")}</b> {ui("Review the names, then send it to their previews. Select any learner to try the next problem.")}</p>
          <p>
            {ui("Try answering")} · {ui("Manual review keeps audio and text in this tab. Open Teacher view to see your answer.")}</p>
          <p>
            {ui("Demo voices are synthetic. The transcripts and suggestions come from earlier Sarvam tests.")}</p>
          <p>
            {ui("Each visitor gets a separate practice class. Reloading clears it. Only explicitly saved replies persist on this device. The server counts requests for a shared limit of 60 per day and 180 total. Do not enter personal information.")}</p>
          <div className="line spread">
            <button className="outline" onClick={() => open('reset')}>
              {ui("Reset class")}</button>
            <button className="primary" onClick={close}>
              {ui("Got it")}</button>
          </div>
        </Dialog>
      )}
      {(modal === 'reset' || modal === 'delete') && (
        <Dialog title={modal === 'reset' ? ui("Reset this class?") : ui("Delete this answer?")} close={close}>
          <p>
            {modal === 'reset'
              ? ui("This clears the current class, including new student work and unsaved recordings. Replies saved to your library stay on this device.")
              : ui("The answer, recording and retry will be removed from this class. Any earlier group reply stays with the other learners.")}
          </p>
          <div className="line spread">
            <button className="outline" onClick={close}>
              {ui("Cancel")}</button>
            <button
              className="primary"
              onClick={() => (modal === 'reset' ? window.location.reload() : drop())}
            >
              {modal === 'reset' ? ui("Reset class") : ui("Delete answer")}
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
