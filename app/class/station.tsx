import { AudioLines, ScanLine, Send } from 'lucide-react'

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
