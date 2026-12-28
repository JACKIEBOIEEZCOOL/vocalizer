'use client'
import { ui } from '../locale'
import { suggestion } from '../suggestions'
import { preferredLanguage } from './voice-language'
import { languageOf, languages, replyLanguages } from '../languages'
import { Resonance } from './resonance'
import './teacher.css'
import { useState, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowUpRight,
  Check,
  LockKeyhole,
  MessageCircleReply,
  Send,
  Trash2,
  Bookmark,
  CheckCircle2,
} from 'lucide-react'
import { shelf, Recorder, type Saved } from '../audio'
import { Prepared } from './prepared'
import { type Lesson, topicsFor } from '../lesson'
import { base } from '../math'
import {
  type Access,
  type Entry,
  api,
  href,
  CopyLink,
  Listen,
  useClip,
  useTask,
  dateLabel,
  encode,
} from './shared'

const defaultTitle = (bucket: string) =>
  base.find((b) => b.id === bucket)?.title ?? (bucket === 'manual' ? 'Teacher review' : bucket.slice(7))
const tag = (s: Entry) => s.nickname + ' · ' + s.id.slice(0, 5)
const state = (s: Entry) =>
  s.result === 'yes'
    ? ui("Correct on retry")
    : s.result
      ? ui("Needs help")
      : s.reply
        ? ui("Awaiting retry")
        : ui("To review")
function Evidence({ s }: { s: Entry }) {
  const i = s.quote ? s.explanation.indexOf(s.quote) : -1
  return (
    <>
      {s.explanation && (
        <p className="liveText">
          {i < 0 ? (
            s.explanation
          ) : (
            <>
              {s.explanation.slice(0, i)}
              <mark>{s.quote}</mark>
              {s.explanation.slice(i + s.quote.length)}
            </>
          )}
        </p>
      )}
      {s.extra && (
        <p className="liveText">
          <strong>{ui("Follow-up")}</strong> · {s.extra}
        </p>
      )}
    </>
  )
}

function Group({
  lesson,
  token,
  refresh,
  bucket,
  students,
  buckets,
  notify,
}: {
  token: string
  refresh: Access['refresh']
  bucket: string
  lesson?: Lesson
  students: Entry[]
  buckets: string[]
  notify: (s: string) => void
}) {
  const topics = lesson ? topicsFor(lesson) : base
  const titleOf = (id: string) => topics.find(g => g.id === id)?.title ?? defaultTitle(id)
  const title = titleOf(bucket)
  const [selected, pick] = useState<Record<string, number>>({}),
    [body, write] = useState(''),
    [lang, language] = useState<string>(() => languages[languageOf(lesson?.language ?? preferredLanguage())][1]),
    [library, librarySet] = useState<Saved[]>([]),
    [saved, save] = useState(false),
    [showText, edit] = useState(false)
  const { clip, change, lock, recording } = useClip(),
    { busy, run, err } = useTask()
  const draft = lesson
    ? (lang === languages[languageOf(lesson.language)][1] ? topicsFor(lesson).find(g => g.id === bucket)?.hint ?? '' : '')
    : suggestion(bucket, lang)
  const chosen = students.filter((s) => selected[s.id] === s.rev)
  const stale = chosen.length !== Object.keys(selected).length
  const locked = recording || busy
  const canSend = chosen.length > 0 && !stale && (!!clip || !!body.trim()) && !locked
  useEffect(() => {
    shelf()
      .then(librarySet)
      .catch(() => {})
  }, [bucket])
  const suggested = library.filter((c) => c.title === title)
  function select(s: Entry) {
    const copy = { ...selected }
    if (copy[s.id] === s.rev) delete copy[s.id]
    else copy[s.id] = s.rev
    pick(copy)
  }
  function move(s: Entry, next: string) {
    if (next === 'new') {
      const name = window.prompt(ui("Name this group in up to 40 characters"))?.trim()
      if (!name) return
      next = 'custom:' + name
    }
    if (next === bucket) return
    run(async () => {
      try {
        await api('move', token, { id: s.id, rev: s.rev, bucket: next })
        const copy = { ...selected }
        delete copy[s.id]
        pick(copy)
        notify(tag(s) + ' ' + ui("moved to") + ' ' + titleOf(next) + '.')
      } finally {
        await refresh()
      }
    })
  }
  function send() {
    if (!canSend) return
    const recipients = chosen.map(({ id, rev }) => ({ id, rev }))
    run(async () => {
      let delivered = false
      try {
        await api('send', token, { bucket, recipients, body, lang, audio: await encode(clip) })
        delivered = true
        pick({})
        write('')
        change(undefined)
        save(false)
        edit(false)
        notify(ui("Feedback sent to") + ' ' + chosen.map(tag).join(', ') + '.')
      } finally {
        await refresh()
        if (!delivered) pick({})
      }
    })
  }
  return (
    <section data-group={bucket} className="panel liveGroup">
      <div className="liveGroupHead">
        <h2>{bucket.startsWith('custom:') ? title : ui(title)} <small>· {students.length}</small></h2>
        <p>
          {bucket === 'manual'
            ? ui("Listen or read, then choose a group or reply here.")
            : ui(topics.find((b) => b.id === bucket)?.description ?? '') || ui("Group created by the teacher.")}
        </p>
      </div>
      {students.map((s) => {
        const included = selected[s.id] === s.rev
        return (
          <article
            key={s.id}
            data-student={s.id}
            className={'liveEntry' + (included ? ' liveChosen' : '')}
          >
            <div className="line wrap liveWho">
              <label>
                <input
                  disabled={locked}
                  aria-label={ui("Include") + ' ' + tag(s)}
                  type="checkbox"
                  checked={included}
                  onChange={() => select(s)}
                />
                <strong>{s.nickname}</strong>
                <small>{s.id.slice(0, 5)}</small>
              </label>
              <span className="liveAnswer">
                {s.answer === 'In recording'
                  ? ui("Voice answer")
                  : lesson ? s.answer : 'x = ' + s.answer.replace(/^x\s*=\s*/i, '')}
              </span>
              <small className={s.result === 'yes' ? 'liveDone' : s.result ? 'danger' : ''}>
                {s.instant === 1 ? ui("Instant reply ·") + ' ' : ''}
                {state(s)}
                {s.retry ? ' · ' + s.retry : ''}
              </small>
            </div>
            <Evidence s={s} />
            {s.recorded === 1 && <Listen token={token} teacher id={s.id} />}
            {!s.reply ? (
              <select
                className="groupAction"
                aria-label={ui("Move") + ' ' + tag(s)}
                disabled={locked}
                value={bucket}
                onChange={(e) => move(s, e.target.value)}
              >
                {buckets.map((b) => (
                  <option key={b} value={b}>
                    {b.startsWith('custom:') ? titleOf(b) : ui(titleOf(b))}
                  </option>
                ))}
                <option value="new">{ui("None of these · New group")}</option>
              </select>
            ) : (
              <button className="textBtn groupAction" disabled={locked} onClick={() => select(s)}>
                <MessageCircleReply />
                {included ? ui("Remove from reply") : ui("Reply again")}
              </button>
            )}
            {s.reply && (
              <details>
                <summary>{ui("Previous feedback ·")} {s.lang}</summary>
                {s.body && <p>{s.body}</p>}
                {s.spoken === 1 && <Listen key={s.reply} token={token} teacher id={s.reply} reply />}
              </details>
            )}
          </article>
        )
      })}
      {stale && (
        <div className="livePad error" role="alert">
          {ui("An answer changed.")}{' '}
          <button className="textBtn" onClick={() => pick({})}>
            {ui("Clear selection and review")}</button>
        </div>
      )}
      {(chosen.length > 0 || !!clip || !!body || recording) && (
        <div className="liveComposer liveForm">
          <div className="line spread wrap replyHead">
            <div>
              <h3>{ui("Reply to")} {chosen.length}</h3>
              <p>{chosen.map(tag).join(', ') || ui("Select a learner above.")}</p>
            </div>
            <select
              aria-label={ui("Reply language")}
              value={lang}
              disabled={locked}
              onChange={(e) => {
                const next = e.target.value
                if (!lesson && draft && body === draft && next !== 'Other') write(suggestion(bucket, next))
                language(next)
                save(false)
              }}
            >
              {replyLanguages.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </div>
          {chosen.some((s) => s.reply) && (
            <small>
              {ui("This replaces earlier feedback and starts a new retry for the selected learners.")}</small>
          )}
          {suggested.length > 0 && (
            <select
              aria-label={ui("Suggested replies")}
              disabled={locked}
              value=""
              onChange={(e) => {
                const item = suggested.find((t) => t.id === e.target.value)
                if (!item) return
                language(item.lang)
                write(item.body)
                edit(!!item.body)
                save(true)
                change(
                  item.blob && item.bars && item.duration
                    ? {
                        url: URL.createObjectURL(item.blob),
                        blob: item.blob,
                        bars: item.bars,
                        duration: item.duration,
                      }
                    : undefined,
                )
              }}
            >
              <option value="">{ui("Use a saved reply for")} {bucket.startsWith('custom:') ? title : ui(title)}</option>
              {suggested.map((s, i) => (
                <option value={s.id} key={s.id}>
                  {s.lang} · {s.body.slice(0, 44) || ui("Voice note") + ' ' + (i + 1)}
                </option>
              ))}
            </select>
          )}
          <fieldset disabled={busy} className="liveForm">
            <Recorder
              clip={clip}
              change={(c) => {
                save(false)
                change(c)
              }}
              lock={lock}
            />
            <div className="line wrap">
              {!showText && (
                <button className="textBtn" onClick={() => edit(true)}>
                  {ui("Add text")}</button>
              )}
              {draft && !body && (
                <button
                  className="textBtn"
                  disabled={locked}
                  onClick={() => {
                    write(draft)
                    edit(true)
                    save(false)
                  }}
                >
                  {ui("Use written suggestion")}</button>
              )}
            </div>
            {showText && (
              <label>
                {ui("Written reply (optional)")}<textarea
                  maxLength={1000}
                  rows={3}
                  value={body}
                  onChange={(e) => {
                    write(e.target.value)
                    save(false)
                  }}
                />
              </label>
            )}
          </fieldset>
          <div className="line wrap spread">
            <button
              className="textBtn"
              disabled={locked || (!clip && !body.trim()) || saved}
              onClick={() =>
                run(async () => {
                  const item: Saved = {
                    id: crypto.randomUUID(),
                    title,
                    lang,
                    body,
                    blob: clip?.blob,
                    bars: clip?.bars,
                    duration: clip?.duration,
                  }
                  librarySet(await shelf((db) => db.put(item)))
                  save(true)
                })
              }
            >
              {saved ? <Check /> : <Bookmark />}
              {saved ? ui("Saved on this device") : ui("Save on this device")}
            </button>
            <button className="primary" onClick={send} disabled={!canSend}>
              <Send />
              {ui("Approve & send to")} {chosen.length}
            </button>
          </div>
        </div>
      )}
      {err && (
        <div className="error" role="alert">
          {err}
        </div>
      )}
    </section>
  )
}
function AnswerCounts({ items }: { items: Entry[] }) {
  const counts = [
    [items.length, items.length === 1 ? 'answer' : 'answers'],
    [items.filter((s) => !s.reply).length, 'to review'],
    [items.filter((s) => s.reply && !s.retry).length, 'awaiting retry'],
    [items.filter((s) => s.result && s.result !== 'yes').length, 'need help'],
  ] as const
  return (
    <div className="liveCounts" aria-live="polite" aria-atomic="true">
      {counts.map(([count, label]) => (
        <span key={label}><b key={count}>{count}</b> {ui(label)}</span>
      ))}
    </div>
  )
}

function Waiting() {
  return (
    <div className="panel liveWait">
      <Resonance mode="waiting" />
      <h2>{ui("Waiting for the first answer")}</h2>
      <p>
        {ui("Have a student scan the code and explain their answer aloud. It’ll appear here automatically.")}</p>
    </div>
  )
}
export function Teacher({ token, data, refresh }: Access) {
  const [notice, notify] = useState(''),
    { busy, err, run } = useTask()
  const items = data.items,
    invite = href('join', data.invite)
  const groups = new Map<string, Entry[]>()
  for (const item of items) {
    const group = groups.get(item.bucket)
    if (group) group.push(item)
    else groups.set(item.bucket, [item])
  }
  const topics = data.lesson ? topicsFor(data.lesson) : base
  const buckets = Array.from(new Set(['manual', ...topics.map((b) => b.id), ...groups.keys()]))
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => notify(''), 6000)
    return () => clearTimeout(t)
  }, [notice])
  return (
    <>
      <div className="line spread wrap liveHead">
        <div>
          <h1>{data.title}</h1>
          <p>
            {data.lesson ? data.lesson.question : <>{ui("Find all real solutions to")} <strong>x² = 3x</strong></>}
          </p>
        </div>
        <span className="liveSync">{ui("Auto-refresh on")}</span>
      </div>
      <div className="liveDesk">
        <aside className="liveRail">
          <div className="panel livePad">
            <h2>{ui("Invite students")}</h2>
            <QRCodeSVG
              value={invite}
              size={210}
              level="M"
              marginSize={4}
              title={ui("Scan on a phone to join")}
              fgColor="#20221f"
            />
            <CopyLink label={ui("Copy student link")} url={invite} primary />
            <a href={invite} target="_blank" rel="noopener noreferrer">
              {ui("Open student page")}<ArrowUpRight size={16} />
            </a>
          </div>
        </aside>
        <div className="liveInbox">
          <AnswerCounts items={items} />
          <div className="notice line" role="status">
            {notice && <CheckCircle2 aria-hidden="true" />}
            {notice}
          </div>
          {!items.length ? (
            <Waiting />
          ) : (
            <p>{ui("Check each explanation. Tick the students who should hear the same reply.")}</p>
          )}
          {data.lesson && <details className="panel livePrepare">
            <summary>{ui('Answer key')} · {ui('Answer groups')}</summary>
            <p>{data.lesson.question} → <b>{data.lesson.answer}</b></p>
            <p>{data.lesson.retry} → <b>{data.lesson.retryAnswer}</b></p>
            {data.lesson.mistakes.map(g => <p key={g.title}><b>{g.title}</b> · {g.description}</p>)}
          </details>}
          <Prepared token={token} data={data} refresh={refresh} />
          {Array.from(groups, ([bucket, students]) => (
            <Group key={bucket} lesson={data.lesson} {...{ token, refresh, bucket, buckets, students, notify }} />
          ))}
        </div>
        <aside className="liveSecurity">
          <h3 className="line">
            <LockKeyhole />
            {ui("Save your teacher link")}</h3>
          <p>{ui("Anyone with it can manage this class. Share only the student link.")}</p>
          <CopyLink label={ui("Copy private teacher link")} url={href('teach', token)} />
          <small>{ui("Links expire")} {dateLabel(data.expires)}.</small>
          <button
            className="textBtn danger"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  ui("Delete this class, all its submissions and feedback permanently? Saved library copies on this device stay."),
                )
              )
                run(async () => {
                  await api('delete', token)
                  location.replace('#removed')
                })
            }}
          >
            <Trash2 />
            {ui("Delete class")}</button>
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
        </aside>
      </div>
    </>
  )
}
