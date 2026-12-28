'use client'
import { useEffect, useRef } from 'react'

type Mode = 'poster' | 'waiting' | 'ready' | 'speak' | 'listen' | 'think' | 'send'
const tau = Math.PI * 2
const bell = (x: number, center: number, spread: number) => Math.exp(-(((x - center) / spread) ** 2))

// An orthographic stack of elliptical vanes. Vary the tilt and the envelope,
// keeping each band's identity as it travels between the three peaks.
function stack(ctx: CanvasRenderingContext2D, w: number, h: number, phase: number, point: number) {
  const n = Math.round(Math.min(86, Math.max(54, w / 8)))
  const shades = [
    ['#9ecaff','#406fba','#1b366e'], ['#242722','#11130f','#080906'],
    ['#ff6636','#e94718','#8c2809'], ['#ffc932','#e59a0d','#99490b'],
  ]
  const pitch = (w * .96) / n
  for (let i=n; i>=0; i--) {
    const u = i / n
    const focus = bell(u, point, .135)
    const beat = Math.sin(phase + u * tau * 1.4)
    const amp = .045 + .77 * bell(u,.224 + .026*beat,.115) +
      .34 * bell(u,.46,.074) + .95 * bell(u,.695 - .013 * beat,.123) + .08 * bell(u,.91,.05)
    const cy = h * (.52 + .045*Math.sin(u*tau*1.1+phase) - .042*focus)
    const x = w * .02 + u * n * pitch
    const angle = -.26 + .33*Math.sin(tau*u*1.7+phase) + .17*focus
    const ry = h * .41 * amp * (1+.065*beat+.08*focus)
    const rx = pitch * .28 + ry * (.098 + .05 * Math.cos(phase + u*tau))
    const tone = shades[u < .108 ? 1 : u < .345 ? 0 : u < .53 ? 1 : u < .824 ? 2 : 3]
    ctx.beginPath()
    ctx.ellipse(x+pitch*.26, cy+1, rx, ry, angle, 0, tau)
    ctx.fillStyle=tone[2]
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(x, cy, rx, ry, angle, 0, tau)
    ctx.fillStyle=tone[0]
    ctx.fill()
    ctx.lineWidth=.85
    ctx.strokeStyle=tone[1]
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(x, cy, rx*.86, ry*.98, angle, 3.36, 5.1)
    ctx.strokeStyle='rgba(255,255,255,.46)'
    ctx.stroke()
  }
}

function trace(ctx: CanvasRenderingContext2D, mode: Mode, w: number, h: number, time: number, lift: number, point: number) {
  ctx.clearRect(0,0,w,h)
  if (mode === 'poster' || mode === 'waiting') {
    stack(ctx,w,h,time*.95,point)
    return
  }
  // The centre stays clear for the action. Only listening follows microphone RMS.
  const cols = Math.floor(w/8)
  const pitch = w/cols
  for (let i=0;i<cols;i++){
    const x = (i+.5)*pitch
    const d = Math.abs(x-w/2)
    if (d<49) continue
    const u = (d-49)/Math.max(1,w/2-49)
    const wave = .67+.33*Math.sin(time*4.3-u*9 + (x > w/2 ? .58 : 0))
    const envelope = (bell(u,.31,.19)+.61*bell(u,.68,.13)) * (.65+.32*Math.cos(u*15+time*3))
    let amplitude = envelope*wave*.84
    if (mode==='listen') amplitude = envelope*(.13 + .88*lift)
    if (mode==='think') amplitude = .32*bell(u,.5+.4*Math.sin(time*4),.16)
    if (mode==='send') amplitude = .3*bell(u,time%1,.18)
    const size = 5 + (h-8)*amplitude
    ctx.fillStyle = mode==='listen' ? '#cb3b19' : mode==='speak' ? '#305fa2' : mode==='think' ? '#252725' :
      u<.4?'#f45627':u<.68?'#222321':'#76a9e9'
    ctx.beginPath()
    ctx.roundRect(x-2.25,(h-size)*.5,4.5,size,2.25)
    ctx.fill()
  }
}

export function Resonance({mode}:{mode:Mode}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const el=ref.current, ctx=el?.getContext('2d')
    if(!el || !ctx) return
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
    const poster=mode==='poster'
    const loop=['speak','listen','think','send'].includes(mode)
    let frame=0, last=0, time=0, volume=0, level=0, focus=-1, point=-1
    function schedule(){
      if(!frame && !motion.matches && !document.hidden) frame=requestAnimationFrame(render)
    }
    function render(now:number) {
      frame=0
      if(motion.matches) time=focus=point=level=volume=0
      else if(now){
        if(now-last<30) return schedule()
        time+=Math.min(55,now-last)/1000
        last=now
        volume += (level-volume)*.35
        level *= .94
        point += (focus-point)*.13
      }
      const t = loop ? time : Math.min(4,time)
      trace(ctx!,mode,el!.clientWidth,el!.clientHeight,t + (point+1)*.48,volume,point)
      if(loop || time<4 || Math.abs(point-focus)>.001) schedule()
    }
    function resize(){
      const scale=Math.min(devicePixelRatio || 1,2)
      el!.width=Math.round(el!.clientWidth*scale)
      el!.height=Math.round(el!.clientHeight*scale)
      ctx!.setTransform(scale,0,0,scale,0,0)
      cancelAnimationFrame(frame)
      render(0)
    }
    const observer=new ResizeObserver(resize)
    function receive(e:Event){level=Math.min(1,(e as CustomEvent<number>).detail*11);schedule()}
    function move(e:PointerEvent){
      const r=el!.getBoundingClientRect()
      focus=(e.clientX-r.left)/r.width
      schedule()
    }
    function reset(){focus=-1;schedule()}
    observer.observe(el)
    motion.addEventListener('change',resize)
    document.addEventListener('visibilitychange',schedule)
    if(mode==='listen') el.addEventListener('level',receive)
    if(poster) {
      el.addEventListener('pointermove',move)
      el.addEventListener('pointerleave',reset)
    }
    return ()=>{
      observer.disconnect()
      cancelAnimationFrame(frame)
      motion.removeEventListener('change',resize)
      document.removeEventListener('visibilitychange',schedule)
      el.removeEventListener('level',receive)
      el.removeEventListener('pointermove',move)
      el.removeEventListener('pointerleave',reset)
    }
  },[mode])
  return <canvas aria-hidden="true" className={'coil coil-'+mode} ref={ref}/>
}
