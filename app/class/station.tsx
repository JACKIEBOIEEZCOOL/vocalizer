import { AudioLines, ScanLine, Send, UsersRound } from 'lucide-react'

export function ClassSequence() {
  return (
    <ol className="classSequence">
      {([
        [ScanLine, 'Show the QR code', 'Students join on their phones.'],
        [AudioLines, 'Review their reasoning', 'Listen or read, then confirm the groups.'],
        [Send, 'Send one reply per group', 'See who gets the next question right.'],
      ] as const).map(([Icon, head, body]) => {
        return (
          <li key={head}>
            <Icon aria-hidden="true" />
            <div><strong>{head}</strong><p>{body}</p></div>
          </li>
        )
      })}
    </ol>
  )
}

export function AnswerCounts({ total, pending, waiting, help }: {
  total: number; pending: number; waiting: number; help: number
}) {
  return (
    <div className="liveCounts" aria-live="polite" aria-atomic="true">
      <strong><UsersRound aria-hidden="true" /> {total} {total === 1 ? 'answer' : 'answers'}</strong>
      <span><b key={pending}>{pending}</b> to review</span>
      <span><b key={waiting}>{waiting}</b> awaiting retry</span>
      <span className={help ? 'danger' : ''}><b key={help}>{help}</b> need help</span>
    </div>
  )
}
