'use client'
import { useRef, useState } from 'react'
import { ui } from '../locale'
import { batchSize, rankReplies, topicText, type ReplyContext } from '../replies'
import { SavedVoice, type Saved } from '../audio'
import { api, useTask, type Entry } from './shared'

export function mustReview(s: Entry) {
  return !s.reply && (s.review === 'unclear' || s.review === 'limit')
}

export function ReviewCheck({ token, entry, titleOf, keep, locked }: {
  token: string
  entry: Entry
  titleOf: (id: string) => string
  keep: () => void
  locked: boolean
}) {
  const { busy, run, err } = useTask()
  const [scores, setScores] = useState<{id:string; probability:number}[]>()
  const required = mustReview(entry)
  const reason = entry.review === 'waiting' ? 'Waiting for a follow-up'
    : entry.review === 'limit' ? 'Still unclear after two questions' : 'No clear match'
  function compare() {
    run(async () => {
      try {
        const {scores} = await api('compare', token, { id:entry.id, rev:entry.rev, bucket:entry.bucket })
        setScores(scores)
      } catch { throw Error(ui('Comparison unavailable. Review the steps yourself.')) }
    })
  }
  return <div className="reviewCheck">
    <strong>{ui(reason)}</strong>
    {required && <p>{ui("Listen or read, then choose a group or reply here.")}</p>}
    <div className="line wrap">
      {required && <button className="outline" disabled={locked} onClick={keep}>{ui('Keep in group')}</button>}
      {!scores && <button className="textBtn" disabled={busy || locked} onClick={compare}>
        {ui('Compare groups')} · Prism
      </button>}
    </div>
    <div role="status" aria-busy={busy}>
      {busy && ui('Processing…')}
      {scores && !scores.length && <p>Prism · {ui('No clear match')}</p>}
      {scores && scores.length > 0 && <>
        <small>{ui('Model estimates')} · Prism</small>
        {scores.map(({id,probability}) =>
          <div key={id} className="scoreLine">
            <span>{id === 'ask' ? ui('No clear match') : ui(titleOf(id))}</span>
            <meter min={0} max={1} value={probability} aria-hidden="true" />
            <b>{Math.round(probability * 100)}%</b>
          </div>)}
        <small>{ui("Check the reasoning separately.")}</small>
      </>}
    </div>
    {err && <p role="alert" className="error">{err}</p>}
  </div>
}

export function ReplyFinder({ token, bucket, context, library, languages, locked, load }: {
  token: string
  bucket: string
  context: ReplyContext
  library: Saved[]
  languages: string[]
  locked: boolean
  load: (item: Saved) => boolean
}) {
  const panel = useRef<HTMLDetailsElement>(null)
  const [filter, choose] = useState('')
  const [opened, open] = useState(false)
  const [found, results] = useState<{key:string; ids:string[]}>()
  const { busy, run, err } = useTask()
  if (!library.length) return null
  const ranked = rankReplies(library, context, languages)
  const exact = ranked.filter(r => r.exact).map(r => r.item)
  const visible = ranked.filter(r => !filter || r.item.lang === filter)
  const candidates = visible.filter(r => !r.exact && r.item.question && r.item.description)
    .slice(0, batchSize).map(r => r.item)
  const key = JSON.stringify(candidates.map(r => r.id))
  const ids = found?.key === key ? found.ids : []
  const canSearch = candidates.length > 0 && !!context.description && !['ask','correct'].includes(bucket)
  function search() {
    run(async () => {
      try {
        const { indices } = await api('related', token, { bucket, topics: candidates.map(topicText) })
        results({key,ids:indices.map(i => candidates[i].id)})
      } catch { throw Error(ui('Search unavailable. Browse saved replies below.')) }
    })
  }
  return <>
    {!!exact.length && <select aria-label={ui("Suggested replies")} disabled={locked} value=""
      onChange={e => {
        const item = exact.find(t => t.id === e.target.value)
        if (item) load(item)
      }}>
      <option value="">{ui("Use a saved reply for")} {ui(context.title)}</option>
      {exact.map((item,i) => <option value={item.id} key={item.id}>
        {item.lang} · {item.body.slice(0, 44) || ui("Voice note") + ' ' + (i+1)}
      </option>)}
    </select>}
    <details ref={panel} className="replyFinder" onToggle={e => open(e.currentTarget.open)}>
      <summary>{ui("Reply library")} · {library.length}</summary>
      {opened && <>
        <select aria-label={ui('Filter by language')} value={filter} disabled={busy || locked}
          onChange={e => choose(e.target.value)}>
          <option value="">{ui('All languages')}</option>
          {Array.from(new Set(library.map(item => item.lang))).map(l => <option key={l}>{l}</option>)}
        </select>
        {canSearch && !ids.length && <>
          <button className="textBtn" disabled={locked || busy} onClick={search}>
            {ui('Find similar replies')} · Sarvam
          </button>
          <small>{ui('Shares questions and group descriptions only.')} ({candidates.length})</small>
        </>}
        <div role="status">{busy ? ui('Processing…') : ids.length ? ui('Related replies') + ' · ' + ids.length : ''}</div>
        {err && <p className="error" role="alert">{err}</p>}
        {visible.sort((a,b) => {
          const order = (r: typeof a) => r.exact ? -1 : ids.includes(r.item.id) ? ids.indexOf(r.item.id) : 10
          return order(a) - order(b)
        }).map(({item,exact,related}) =>
          <article key={item.id}>
            <small>{item.lang} · {exact ? ui('Same question and group')
              : ids.includes(item.id) ? 'Sarvam · ' + ui('Related replies')
              : related ? ui('Check the question') : ui('Reply library')}</small>
            <b>{item.title}</b>
            <p>{item.question || ui('Original question unavailable')}</p>
            {item.description && !exact && <small>{item.description}</small>}
            {item.body && <p className="liveText">{item.body}</p>}
            {item.blob && <SavedVoice row={item} />}
            <button className="outline" disabled={locked} onClick={() => {
              if (!load(item) || !panel.current) return
              panel.current.open = false
              panel.current.querySelector('summary')?.focus()
            }}>
              {ui('Use for')} {ui(context.title)}
            </button>
          </article>)}
      </>}
    </details>
  </>
}
