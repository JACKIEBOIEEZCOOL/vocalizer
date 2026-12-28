'use client'
import { useEffect, useRef } from 'react'

type Mode = 'poster' | 'waiting' | 'ready' | 'speak' | 'listen' | 'think' | 'send'
const tau = Math.PI * 2
const bell = (x: number, center: number, width: number) =>
  Math.exp(-(((x - center) / width) ** 2))

// Project a single coiled line. Its pitch, contour and tilt identify each turn
// even in a static frame. The space in the middle belongs to the mic glyph.
function trace(ctx: CanvasRenderingContext2D, mode: Mode, w: number, h: number, phase: number, lift: number) {
  const poster = mode === 'poster' || mode === 'waiting'
  const count = poster ? Math.max(32, w / 8.5) : w / (mode === 'think' ? 16 : 6.3)
  const resolution = Math.ceil(count * 52)
  ctx.clearRect(0, 0, w, h)
  ctx.lineWidth = poster ? Math.min(2.6, 1.15 + w / 600) : 1.48
  ctx.strokeStyle = getComputedStyle(ctx.canvas).color
  ctx.beginPath()
  for (let i = -Math.ceil(resolution * .14); i < resolution * 1.14; i++) {
    const u = i / resolution
    const angle = tau * u * count + phase
    const s = Math.sin(angle), c = Math.cos(angle)
    let y = .5, amplitude = 0, skew = 0
    if (poster) {
      const a = bell(u, .25 + lift * .05, .17)
      const b = bell(u, .76 - lift * .06, .155)
      amplitude = .039 + .347 * a + .273 * b
      y += .09 * Math.sin(tau * (1.52 * u - .07)) + lift * .035
      skew = .42 * Math.cos(tau * u) - .24
    } else {
      const d = Math.abs(u - .5) * 2
      const wing = bell(d, .56 + .025 * Math.cos(phase), .212)
      const tail = bell(d, .9, .12)
      if (mode === 'think') amplitude = .049 + .082 * Math.cos(tau * d * 2 + phase) ** 2
      else if (mode === 'listen') amplitude = .04 + (.185 + .23 * lift) * wing + .15 * tail
      else if (mode === 'speak') amplitude = .036 + .31 * wing + .12 * tail
      else if (mode === 'send') amplitude = .035 + .12 * wing
      else amplitude = .026 + .272 * wing + .063 * tail
      y += Math.sin(tau * u * 2 + phase * .2) * wing * .055
      amplitude *= Math.max(0, Math.min(1, (1 - d) * 7))
      skew = .38 * Math.sin(tau * u)
    }
    const r = amplitude * h
    ctx.lineTo(w * u + r * (.56 * s + skew * c), h * y + r * c)
  }
  ctx.stroke()
}

export function Resonance({ mode }: { mode: Mode }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const poster = mode === 'poster'
    const active = mode === 'speak' || mode === 'think'
    let frame = 0, last = 0, target = 0, time = 0
    let current = poster || mode === 'ready' ? -.85 : 0
    function schedule() {
      if (!frame && !motion.matches && !document.hidden) frame = requestAnimationFrame(render)
    }
    function render(now: number) {
      frame = 0
      if (now && now - last < 30) return schedule()
      if (motion.matches) time = target = current = 0
      else if (now) {
        time += Math.min(now - last, 50) / 1000
        current += (target - current) * .23
      }
      last = now
      const phase = active ? time * 2.5 : current * 1.5
      trace(ctx!, mode, el!.clientWidth, el!.clientHeight, phase, current)
      if (active || Math.abs(target - current) > .002) schedule()
    }
    function resize() {
      const scale = Math.min(window.devicePixelRatio || 1, 2)
      el!.width = Math.round(el!.clientWidth * scale)
      el!.height = Math.round(el!.clientHeight * scale)
      ctx!.setTransform(scale, 0, 0, scale, 0, 0)
      cancelAnimationFrame(frame)
      render(0)
    }
    function level(event: Event) {
      target = Math.min(1, (event as CustomEvent<number>).detail * 9)
      schedule()
    }
    function point(event: PointerEvent) {
      if (event.pointerType !== 'mouse') return
      const box = el!.getBoundingClientRect()
      target = 2 * (event.clientX - box.left) / box.width - 1
      schedule()
    }
    function reset() {
      target = 0
      schedule()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    motion.addEventListener('change', resize)
    if (active) document.addEventListener('visibilitychange', schedule)
    if (mode === 'listen') el.addEventListener('level', level)
    if (poster) {
      el.addEventListener('pointermove', point)
      el.addEventListener('pointerleave', reset)
    }
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      motion.removeEventListener('change', resize)
      document.removeEventListener('visibilitychange', schedule)
      el.removeEventListener('level', level)
      el.removeEventListener('pointermove', point)
      el.removeEventListener('pointerleave', reset)
    }
  }, [mode])
  return <canvas aria-hidden="true" className={'coil coil-' + mode} ref={ref} />
}

