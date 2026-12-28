'use client'
import { ui } from './locale'

import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, ScanLine } from 'lucide-react'
import { VoiceLanguage, useInterfaceLanguage } from './class/voice-language'
import { Resonance } from './class/resonance'
import './studio.css'

export function Brand() {
  return (
    <a className="brand" aria-label={ui("Phir Se home")} href="/">
      <img width="36" height="36" alt="" src="/favicon.svg" />
      Phir Se
    </a>
  )
}

export default function Home() {
  const language = useInterfaceLanguage()
  const [back, setBack] = useState('')
  useEffect(() => {
    document.title = ui("Phir Se · Home")
    if (!document.referrer || history.length < 2) return
    const from = new URL(document.referrer)
    if (from.origin !== location.origin) return
    if (/^\/class\/?$/.test(from.pathname)) setBack(ui("Back to class"))
    if (/^\/demo\/?$/.test(from.pathname)) setBack(ui("Back to sample"))
  }, [language])
  return (
    <>
      <header>
        <div className="shell line spread liveBar">
          <Brand />
          <VoiceLanguage />
          {back && <button className="textBtn" onClick={() => history.back()}><ArrowLeft />{back}</button>}
        </div>
      </header>
      <main className="shell home">
        <div className="studioPoster">
          <h1>{ui("Hear how students solve maths.")}</h1>
          <Resonance mode="poster" />
        </div>
        <div className="homeLinks">
          <h2>{ui("Teaching a class?")}</h2>
          <p>{ui("Hear how students solved one equation. Record a reply for everyone who took the same step.")}</p>
          <a className="primary" href="/class">{ui("Start a live class")} <ArrowRight /></a>
          <a className="outline" href="/demo">{ui("Try sample class")} <ArrowRight /></a>
          <section>
            <h2><ScanLine /> {ui("Joining as a student?")}</h2>
            <p>{ui("Scan your teacher’s QR code or open their link. To see feedback, use your private return link.")}</p>
          </section>
        </div>
      </main>
    </>
  )
}
