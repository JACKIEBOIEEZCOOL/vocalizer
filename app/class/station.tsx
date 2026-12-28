import { ui } from '../locale'
import { AudioLines, ScanLine, Send } from 'lucide-react'

export function ClassSequence() {
  return (
    <ol className="classSequence">
      {([
        [ScanLine, ui("Show the QR code"), ui("Students join on their phones.")],
        [AudioLines, ui("Review their reasoning"), ui("Listen or read, then confirm the groups.")],
        [Send, ui("Send one reply per group"), ui("See who gets the next question right.")],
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
