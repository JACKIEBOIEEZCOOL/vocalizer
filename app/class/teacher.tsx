'use client'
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
  UsersRound,
  CheckCircle2,
} from 'lucide-react'
import { shelf, Recorder, type Saved } from '../audio'
import { Prepared } from './prepared'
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

const titleOf = (bucket: string) =>
  base.find((b) => b.id === bucket)?.title ?? (bucket === 'manual' ? 'Teacher review' : bucket.slice(7))
const tag = (s: Entry) => s.nickname + ' · ' + s.id.slice(0, 5)
const state = (s: Entry) =>
  s.result === 'yes'
    ? 'Correct on retry'
    : s.result
      ? 'Needs help'
      : s.reply
        ? 'Awaiting retry'
        : 'To review'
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
          <strong>Follow-up</strong> · {s.extra}
        </p>
      )}
    </>
  )
}

function Group({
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
  students: Entry[]
  buckets: string[]
  notify: (s: string) => void
}) {
  const title = titleOf(bucket),
    draft = base.find((b) => b.id === bucket)?.body
  const [selected, pick] = useState<Record<string, number>>({}),
    [body, write] = useState(''),
    [lang, language] = useState('Hinglish'),
    [library, librarySet] = useState<Saved[]>([]),
    [saved, save] = useState(false),
    [showText, edit] = useState(false)
  const { clip, change, lock, recording } = useClip(),
    { busy, run, err } = useTask()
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
      const name = window.prompt('Name this group in up to 40 characters')?.trim()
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
        notify(tag(s) + ' moved to ' + titleOf(next) + '.')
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
        notify('Feedback sent to ' + chosen.map(tag).join(', ') + '.')
      } finally {
        await refresh()
        if (!delivered) pick({})
      }
    })
  }
  return (
    <section data-group={bucket} className="panel liveGroup">
      <div className="line spread wrap liveGroupHead">
        <div>
          <h2>
            {title} <small>· {students.length}</small>
          </h2>
          <p>
            {bucket === 'manual'
              ? 'Listen or read, then choose a group or reply here.'
              : base.find((b) => b.id === bucket)?.description || 'Group created by the teacher.'}
          </p>
        </div>
      </div>
      {students.map((s) => {
        const included = selected[s.id] === s.rev
        return (
          <article
            key={s.id}
            data-student={s.id}
            className={'liveEntry' + (included ? ' liveChosen' : '')}
          >
            <div className="line spread wrap">
              <div className="line wrap liveWho">
                <label>
                  <input
                    disabled={locked}
                    aria-label={'Include ' + tag(s)}
                    type="checkbox"
                    checked={included}
                    onChange={() => select(s)}
                  />
                  <strong>{s.nickname}</strong>
                  <small>{s.id.slice(0, 5)}</small>
                </label>
                <span className="liveAnswer">
                  {s.answer === 'In recording'
                    ? 'Voice answer'
                    : 'x = ' + s.answer.replace(/^x\s*=\s*/i, '')}
                </span>
                <small className={s.result === 'yes' ? 'liveDone' : s.result ? 'danger' : ''}>
                  {s.instant === 1 ? 'Instant reply · ' : ''}
                  {state(s)}
                  {s.retry ? ' · ' + s.retry : ''}
                </small>
              </div>
              {!s.reply ? (
                <select
                  aria-label={'Move ' + tag(s)}
                  disabled={locked}
                  value={bucket}
                  onChange={(e) => move(s, e.target.value)}
                >
                  {buckets.map((b) => (
                    <option key={b} value={b}>
                      {titleOf(b)}
                    </option>
                  ))}
                  <option value="new">None of these · New group</option>
                </select>
              ) : (
                <button className="textBtn" disabled={locked} onClick={() => select(s)}>
                  <MessageCircleReply />
                  {included ? 'Remove from reply' : 'Reply again'}
                </button>
              )}
            </div>
            <Evidence s={s} />
            {s.recorded === 1 && <Listen token={token} teacher id={s.id} />}
            {s.reply && (
              <details>
                <summary>Previous feedback · {s.lang}</summary>
                {s.body && <p>{s.body}</p>}
                {s.spoken === 1 && <Listen key={s.reply} token={token} teacher id={s.reply} reply />}
              </details>
            )}
          </article>
        )
      })}
      {stale && (
        <div className="livePad error" role="alert">
          An answer changed.{' '}
          <button className="textBtn" onClick={() => pick({})}>
            Clear selection and review
          </button>
        </div>
      )}
      {(chosen.length > 0 || !!clip || !!body || recording) && (
        <div className="liveComposer liveForm">
          <div className="line spread wrap">
            <div>
              <h3>Reply to {chosen.length}</h3>
              <p>{chosen.map(tag).join(', ') || 'Select a learner above.'}</p>
            </div>
            <select
              aria-label="Reply language"
              value={lang}
              disabled={locked}
              onChange={(e) => language(e.target.value)}
            >
              {['Hinglish', 'Hindi', 'English', 'Telugu', 'Other'].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </div>
          {chosen.some((s) => s.reply) && (
            <small>
              This replaces earlier feedback and starts a new retry for the selected learners.
            </small>
          )}
          {suggested.length > 0 && (
            <select
              aria-label="Suggested replies"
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
              <option value="">Use a saved reply for {title}</option>
              {suggested.map((s, i) => (
                <option value={s.id} key={s.id}>
                  {s.lang} · {s.body.slice(0, 44) || 'Voice note ' + (i + 1)}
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
                  Add text
                </button>
              )}
              {draft && !body && (
                <button
                  className="textBtn"
                  disabled={locked}
                  onClick={() => {
                    write(draft)
                    edit(true)
                    save(false)
                    language('English')
                  }}
                >
                  Use written suggestion
                </button>
              )}
            </div>
            {showText && (
              <label>
                Written reply (optional)
                <textarea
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
              {saved ? 'Saved on this device' : 'Save on this device'}
            </button>
            <button className="primary" onClick={send} disabled={!canSend}>
              <Send />
              Approve &amp; send to {chosen.length}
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
function Waiting() {
  return (
    <div className="panel liveWait">
      <svg width="218" height="125" viewBox="0 0 218 125" aria-hidden="true">
        <g transform="rotate(-5 106 62)">
          <path
            fill="#d3efcf"
            d="M20 13h137q16 0 16 16v39q0 16-16 16H58L33 101V84H20Q4 84 4 68V29Q4 13 20 13Z"
          />
          {[7, 17, 30, 17, 9, 22, 41, 32, 16, 10, 22, 12, 25, 32, 18, 6, 13, 8].map((h, i) => (
            <rect key={i} x={27 + i * 7} y={49 - h / 2} width="4" rx="2" height={h} fill="#086850" />
          ))}
        </g>
        <g transform="rotate(7 171 89)">
          <path
            d="M141 53h56q13 0 13 13v22q0 13-13 13h-4v12l-18-12h-34q-13 0-13-13V66q0-13 13-13Z"
            fill="#143f3c"
          />
          {[151, 169, 187].map((i) => (
            <circle key={i} cx={i} cy="77" r="4.5" fill="#cff28d" />
          ))}
        </g>
      </svg>
      <h2>Waiting for the first answer</h2>
      <p>
        Have a student scan the code and explain their answer aloud. It’ll appear here automatically.
      </p>
    </div>
  )
}
export function Teacher({ token, data, refresh }: Access) {
  const [notice, notify] = useState(''),
    { busy, err, run } = useTask()
  const items = data.items,
    invite = href('join', data.invite)
  const groups = Array.from(new Set(items.map((s) => s.bucket))),
    buckets = Array.from(new Set(['manual', ...base.map((b) => b.id), ...groups]))
  const todo = items.filter((s) => !s.reply).length,
    help = items.filter((s) => s.result && s.result !== 'yes').length
  useEffect(() => {
    const t = setTimeout(() => notify(''), 6000)
    return () => clearTimeout(t)
  }, [notice])
  return (
    <>
      <div className="line spread wrap liveHead">
        <div>
          <h1>{data.title}</h1>
          <p>
            Find all real solutions to <strong>x² = 3x</strong>
          </p>
        </div>
        <div className="line wrap">
          <span className="liveSync">Auto-refresh on</span>
          <CopyLink label="Copy private teacher link" url={href('teach', token)} />
        </div>
      </div>
      <div className="liveDesk">
        <aside className="liveRail">
          <div className="panel livePad">
            <h2>Invite students</h2>
            <QRCodeSVG
              value={invite}
              size={210}
              level="M"
              marginSize={4}
              title="Scan on a phone to join"
              fgColor="#102f2b"
            />
            <CopyLink label="Copy student link" url={invite} primary />
            <a href={invite} target="_blank" rel="noopener noreferrer">
              Open student page
              <ArrowUpRight size={16} />
            </a>
          </div>
          <div className="liveSecurity">
            <h3 className="line">
              <LockKeyhole />
              Save your teacher link
            </h3>
            <p>Anyone with it can manage this class. Share only the student link.</p>
            <small>Links expire {dateLabel(data.expires)}.</small>
            <button
              className="textBtn danger"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    'Delete this class, all its submissions and feedback permanently? Saved library copies on this device stay.',
                  )
                )
                  run(async () => {
                    await api('delete', token)
                    location.replace('#removed')
                  })
              }}
            >
              <Trash2 />
              Delete class
            </button>
            {err && (
              <p className="error" role="alert">
                {err}
              </p>
            )}
          </div>
        </aside>
        <div className="liveInbox">
          <div className="line wrap liveCounts" aria-live="polite">
            <strong>
              <UsersRound />
              {items.length} {items.length === 1 ? 'answer' : 'answers'}
            </strong>
            <span>{todo} to review</span>
            <span>{items.filter((s) => s.reply && !s.retry).length} awaiting retry</span>
            <span className={help ? 'danger' : ''}>{help} need help</span>
          </div>
          {notice && (
            <div className="notice line" role="status">
              <CheckCircle2 />
              {notice}
            </div>
          )}
          {!items.length ? (
            <Waiting />
          ) : (
            <p>Check each explanation. Tick the students who should hear the same reply.</p>
          )}
          <Prepared token={token} data={data} refresh={refresh} />
          {groups.map((bucket) => (
            <Group
              key={bucket}
              {...{ token, refresh, bucket, buckets, notify }}
              students={items.filter((s) => s.bucket === bucket)}
            />
          ))}
        </div>
      </div>
    </>
  )
}
