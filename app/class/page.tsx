'use client'
import { ui } from '../locale'
import { VoiceLanguage, useInterfaceLanguage } from './voice-language'
import { Brand } from '../home'
import { EditableName } from './editable-name'
import { Resonance } from './resonance'
import { useEffect, useState, useRef } from 'react'
import { ArrowRight, ArrowLeft, LockKeyhole } from 'lucide-react'
import { ClassSequence } from './station'
import '../studio.css'
import { Question, api, href, newKey, useRoom, useTask } from './shared'
import { Join, Student } from './student'
import { Teacher } from './teacher'

function Create() {
  const [customTitle, set] = useState<string>(),
    key = useRef(''),
    { busy, err, run } = useTask()
  const title = customTitle ?? ui("Class 10 maths")
  return (
    <div className="station">
      <div className="studioPoster">
        <h1>{ui("Start a live class")}</h1>
        <p>
          {ui("Hear how each student solved the same problem, then reply to everyone who took the same step.")}</p>
        <Resonance mode="poster" />
      </div>
      <form
        className="stationDesk liveForm"
        onSubmit={(e) => {
          e.preventDefault()
          run(async () => {
            key.current ||= newKey()
            await api('create', key.current, { title })
            location.replace(href('teach', key.current))
          })
        }}
      >
        <Question />
        <h2>{ui("Class details")}</h2>
        <EditableName label={ui("Class name")} value={title} maxLength={60} onChange={set} disabled={busy} />
        <p className="line">
          <LockKeyhole />
          {ui("Keep your teacher link private. Anyone with it can manage the class.")}</p>
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        <button className="primary" disabled={busy || !title.trim()}>
          {busy ? ui("Creating…") : ui("Create class")}
          <ArrowRight />
        </button>
        <small>{ui("One question · Up to 60 learners · Links expire in 7 days")}</small>
      </form>
      <ClassSequence />
    </div>
  )
}
function Active({ hash }: { hash: string }) {
  const [role, token] = hash.slice(1).split('=')
  const op = role === 'teach' ? 'teacher' : role === 'join' ? 'info' : 'student'
  const { data, err, refresh } = useRoom(op, token)
  useEffect(() => {
    document.title =
      (role === 'teach' ? ui("Teacher") : data?.item?.reply ? ui("Feedback received") : ui("Student")) + ' · Phir Se'
  }, [data, role])
  return (
    <>
      {err && (
        <div className="line wrap error" role="alert">
          {err}
          <button className="textBtn" onClick={refresh}>
            {ui("Try again")}</button>
        </div>
      )}
      {!data ? (
        !err && <p role="status">{ui("Opening class…")}</p>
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
  useInterfaceLanguage()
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
          <div className="line">
            <Brand />
            {!hash && <span className="studioRole">{ui("Teacher workspace")}</span>}
          </div>
          {!hash?.startsWith('#join=') && !hash?.startsWith('#answer=') && <VoiceLanguage />}
          {!hash ? (
            <a href="/demo">
              <ArrowLeft size={17} />
              {ui("Try sample class")}</a>
          ) : (
            <span>{hash.startsWith('#teach=') ? ui("Teacher") : ui("Student")}</span>
          )}
        </div>
      </header>
      <main className="shell liveRoot">
        {hash === undefined ? (
          <p>{ui("Opening class…")}</p>
        ) : !hash ? (
          <Create />
        ) : /^#(teach|join|answer)=[a-f0-9]{64}$/.test(hash) ? (
          <Active hash={hash} key={hash} />
        ) : (
          <div className="panel livePad">
            <h2>{hash === '#removed' ? ui("Deleted") : ui("Link unavailable")}</h2>
            <p>
              {hash === '#removed'
                ? ui("You can close this tab.")
                : ui("Open the full link you saved or ask your teacher for a new invitation.")}
            </p>
          </div>
        )}
      </main>
    </>
  )
}
