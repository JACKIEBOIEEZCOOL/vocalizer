'use client'
import { useState } from 'react'
import { pendingTurn, type Turn } from '../dialogue'
import { ui } from '../locale'
import { SpokenStep } from './speech'

const lang = (t: Turn) => t.language === 'od' ? 'or' : t.language

export function Transcript({ turns, quote }: { turns?: Turn[]; quote?: string }) {
  return turns?.map((turn, i) => {
    const answer = turn.reply || ''
    const index = quote && i === turns.length - 1 ? answer.indexOf(quote) : -1
    return <div key={i} className="liveText" data-exchange={i}>
      <strong>{ui("Follow-up")} {i + 1}</strong> · <span lang={lang(turn)}>{turn.question}</span>
      {answer && <p>{index < 0 || !quote ? answer : <>
        {answer.slice(0, index)}<mark>{quote}</mark>{answer.slice(index + quote.length)}
      </>}</p>}
    </div>
  })
}

export function FollowUp({ turns, busy, commit, sample = false }: {
  turns: Turn[]
  sample?: boolean
  busy: boolean
  commit: (value: string, consent: boolean) => void
}) {
  const turn = pendingTurn(turns)
  const [analyse, allow] = useState(true)
  if (!turn) return null
  return <section className="liveForm" data-followup={turns.length}>
    <div aria-live="polite" aria-atomic="true">
      <small>{ui("Your steps")} “{turn.anchor}”</small>
      <h2 lang={lang(turn)}>{turn.question}</h2>
    </div>
    <SpokenStep key={turn.question} question={turn.question} language={turn.language}
      busy={busy} commit={v => commit(v.trim(), analyse)} manualOnly={!analyse}
      permissions={<label className="consent">
        <input type="checkbox" checked={analyse} disabled={busy} onChange={e => allow(e.target.checked)} />
        {ui("Use Sarvam for transcription and grouping. Optional.")}
      </label>} />
    <small role="status">{busy ? ui("Processing…") : sample ? ui("Only the previews in this tab will change.") : ui("Optional. Your first answer is already with your teacher.")}</small>
  </section>
}
