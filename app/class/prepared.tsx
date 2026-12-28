'use client'
import { ui } from '../locale'
import { replyLanguages } from '../languages'
import { useState } from 'react'
import { Check, Mic } from 'lucide-react'
import { Recorder } from '../audio'
import { topicsFor } from '../lesson'
import { base } from '../math'
import { type Access, api, useTask, useClip, encode, Listen } from './shared'
const defaults = base.filter((t) => ['divide', 'reject', 'checked'].includes(t.id))
export function Prepared({ token, data, refresh }: Access) {
  const ready = data.prepared || []
  const options = data.lesson ? topicsFor(data.lesson).filter(g => g.id.startsWith('mistake-')) : defaults
  const [bucket, choose] = useState(options[0].id),
    [lang, setLang] = useState('Hinglish')
  const { clip, lock, change, recording } = useClip(),
    { busy, run, err } = useTask()
  const existing = ready.find((r) => r.bucket === bucket),
    locked = recording || busy
  function update() {
    run(async () => {
      try {
        if (existing) await api('unprepare', token, { bucket, id: existing.id })
        else await api('prepare', token, { bucket, lang, audio: await encode(clip) })
        change(undefined)
      } finally {
        await refresh()
      }
    })
  }
  return (
    <details
      className="panel livePrepare"
      onToggle={(e) => {
        if (recording && !e.currentTarget.open) e.currentTarget.open = true
      }}
    >
      <summary>{ui("Instant voice replies ·")} {ready.length ? ready.length + ' ' + ui("approved") : ui("Optional")}</summary>
      <div className="liveForm">
        <p>
          {ui("Pre-approve a recording for future students who confirm the same mistake aloud. Other answers wait for you. Leave out names and personal details.")}</p>
        <div className="line wrap">
          <select
            aria-label={ui("Mistake for instant feedback")}
            disabled={locked}
            value={bucket}
            onChange={(e) => {
              if (clip && !confirm(ui("Discard your unsaved recording?"))) return
              change(undefined)
              choose(e.target.value)
            }}
          >
            {options.map((t) => (
              <option key={t.id} value={t.id}>
                {data.lesson ? t.title : ui(t.title)}
                {ready.some((x) => x.bucket === t.id) ? ' ' + ui("· Approved") : ''}
              </option>
            ))}
          </select>
          {existing ? (
            <strong className="line">
              <Check />
              {ui("Approved ·")} {existing.lang}
            </strong>
          ) : (
            <select
              aria-label={ui("Instant reply language")}
              disabled={locked}
              value={lang}
              onChange={(e) => setLang(e.target.value)}
            >
              {replyLanguages.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          )}
        </div>
        <p>{ui(options.find((t) => t.id === bucket)?.description ?? '')}</p>
        {existing ? (
          <>
            <Listen teacher reply token={token} id={existing.id} />
            <small>{ui("Stopping this reply keeps feedback already delivered.")}</small>
            <button className="outline" disabled={busy} onClick={update}>
              {ui("Stop instant replies for this group")}</button>
          </>
        ) : (
          <>
            <fieldset disabled={busy}>
              <Recorder clip={clip} lock={lock} change={change} />
            </fieldset>
            {clip && (
              <button className="primary" disabled={locked} onClick={update}>
                <Mic />
                {ui("Approve for future matches")}</button>
            )}
          </>
        )}
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
      </div>
    </details>
  )
}
