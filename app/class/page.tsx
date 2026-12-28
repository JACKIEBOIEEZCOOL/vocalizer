'use client'
import { EditableName } from './editable-name'
import { Resonance } from './resonance'
import { useEffect, useState, useRef } from 'react'
import { ArrowRight, ArrowLeft, LockKeyhole, ScanLine, AudioLines, Send } from 'lucide-react'
import { Question, api, href, newKey, useRoom, useTask } from './shared'
import { Join, Student } from './student'
import { Teacher } from './teacher'

function Create() {
  const [title, set] = useState('Class 10 maths'),
    key = useRef(''),
    { busy, err, run } = useTask()
  return (
    <div className="liveStart">
      <div className="liveIntro">
        <small className="liveKicker">Teacher workspace</small>
        <h1>Start a <span><em>live</em> class</span></h1>
        <p>
          Hear how each student solved the same problem, then reply to everyone who took the same step.
        </p>
        <Resonance mode="poster" />
        <ol>
          {[
            [<ScanLine />, 'Show the QR code', 'Students join on their phones.'],
            [<AudioLines />, 'Review their reasoning', 'Listen or read, then confirm the groups.'],
            [<Send />, 'Send one reply per group', 'See who gets the next question right.'],
          ].map(([icon, head, body], i) => (
            <li key={i}>
              <span>{icon}</span>
              <div>
                <strong>{head}</strong>
                <p>{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <form
        className="panel livePad liveForm"
        onSubmit={(e) => {
          e.preventDefault()
          run(async () => {
            key.current ||= newKey()
            await api('create', key.current, { title })
            location.replace(href('teach', key.current))
          })
        }}
      >
        <h2>Class details</h2>
        <EditableName label="Class name" value={title} maxLength={60} onChange={set} disabled={busy} />
        <Question />
        <p className="line">
          <LockKeyhole />
          Keep your teacher link private. Anyone with it can manage the class.
        </p>
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        <button className="primary" disabled={busy || !title.trim()}>
          {busy ? 'Creating…' : 'Create class'}
          <ArrowRight />
        </button>
        <small>One question · Up to 60 learners · Links expire in 7 days</small>
      </form>
    </div>
  )
}
function Active({ hash }: { hash: string }) {
  const [role, token] = hash.slice(1).split('=')
  const op = role === 'teach' ? 'teacher' : role === 'join' ? 'info' : 'student'
  const { data, err, refresh } = useRoom(op, token)
  useEffect(() => {
    document.title =
      (role === 'teach' ? 'Teacher' : data?.item?.reply ? 'Feedback received' : 'Student') + ' · Phir Se'
  }, [data, role])
  return (
    <>
      {err && (
        <div className="line wrap error" role="alert">
          {err}
          <button className="textBtn" onClick={refresh}>
            Try again
          </button>
        </div>
      )}
      {!data ? (
        !err && <p role="status">Opening class…</p>
      ) : role === 'teach' ? (
        <Teacher {...{ token, data, refresh }} />
      ) : role === 'join' ? (
        <Join {...{ token, data, refresh }} />
      ) : (
        <Student {...{ token, data, refresh }} />
      )}
    </>
  )
}
export default function LiveClass() {
  const [hash, set] = useState<string>()
  useEffect(() => {
    function read() {
      set(location.hash)
      window.scrollTo(0, 0)
    }
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  return (
    <>
      <header>
        <div className="shell line spread liveBar">
          <div className="brand">
            <img width="36" height="36" alt="" src="/favicon.svg" />
            Phir Se
          </div>
          {!hash ? (
            <a href="/demo">
              <ArrowLeft size={17} />
              Try sample class
            </a>
          ) : (
            <span>{hash.startsWith('#teach=') ? 'Teacher' : 'Student'}</span>
          )}
        </div>
      </header>
      <main className="shell liveRoot">
        {hash === undefined ? (
          <p>Opening class…</p>
        ) : !hash ? (
          <Create />
        ) : /^#(teach|join|answer)=[a-f0-9]{64}$/.test(hash) ? (
          <Active hash={hash} key={hash} />
        ) : (
          <div className="panel livePad">
            <h2>{hash === '#removed' ? 'Deleted' : 'Link unavailable'}</h2>
            <p>
              {hash === '#removed'
                ? 'You can close this tab.'
                : 'Open the full link you saved or ask your teacher for a new invitation.'}
            </p>
          </div>
        )}
      </main>
    </>
  )
}
