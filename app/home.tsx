'use client'

import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, ScanLine } from 'lucide-react'
import { Resonance } from './class/resonance'
import './studio.css'

export function Brand() {
  return (
    <a className="brand" aria-label="Phir Se home" href="/">
      <img width="36" height="36" alt="" src="/favicon.svg" />
      Phir Se
    </a>
  )
}

export default function Home() {
  const [back, setBack] = useState('')
  useEffect(() => {
    document.title = 'Phir Se · Home'
    if (!document.referrer || history.length < 2) return
    const from = new URL(document.referrer)
    if (from.origin !== location.origin) return
    if (/^\/class\/?$/.test(from.pathname)) setBack('Back to class')
    if (/^\/demo\/?$/.test(from.pathname)) setBack('Back to sample')
  }, [])
  return (
    <>
      <header>
        <div className="shell line spread liveBar">
          <Brand />
          {back && <button className="textBtn" onClick={() => history.back()}><ArrowLeft />{back}</button>}
        </div>
      </header>
      <main className="shell home">
        <div className="studioPoster">
          <h1>How did you<br />get there?</h1>
          <Resonance mode="poster" />
        </div>
        <div className="homeLinks">
          <h2>Teaching a class?</h2>
          <p>Hear how students solved one equation. Record a reply for everyone who took the same step.</p>
          <a className="primary" href="/class">Start a live class <ArrowRight /></a>
          <a className="outline" href="/demo">Try sample class <ArrowRight /></a>
          <section>
            <h2><ScanLine /> Joining as a student?</h2>
            <p>Scan your teacher’s QR code or open their link. To see feedback, use your private return link.</p>
          </section>
        </div>
      </main>
    </>
  )
}
