/**
 * Baby.tsx — Baby Play (#/baby): a grown-up sets it up, then the whole screen is a gentle toy
 * (src/baby/babyplay.ts). Little hands can't leave by accident: the only way out is to hold the
 * 🔒 in the corner for three seconds and then answer a sum.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { startBaby, type BabyDebug } from '@/baby/babyplay'
import { drawAnimal } from '@/baby/animals'

const TIMES = [5, 10, 15, 20, 0]
const HOLD_MS = 3000
declare global { interface Window { __babyDebug?: () => BabyDebug & { screen: string }; __babyNext?: () => void } }

function param(name: string): string | null {
  try { return new URLSearchParams(window.location.search).get(name) } catch { return null }
}
function saved<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v === null ? fallback : (JSON.parse(v) as T) } catch { return fallback }
}

export default function Baby() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const toy = useRef<ReturnType<typeof startBaby> | null>(null)
  const wake = useRef<{ release: () => Promise<void> } | null>(null)
  const [screen, setScreen] = useState<'setup' | 'play' | 'gate'>('setup')
  const [minutes, setMinutes] = useState<number>(() => saved('game.babyMinutes', 10))
  const [sound, setSound] = useState<boolean>(() => saved('game.babySound', true))
  const [hold, setHold] = useState(0)
  const [sum, setSum] = useState({ a: 3, b: 4, picks: [6, 7, 9] })
  const holdRaf = useRef(0)

  const keepAwake = useCallback(async () => {
    try {
      const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
      if (wl) wake.current = await wl.request('screen')
    } catch { /* not allowed here */ }
  }, [])

  const begin = () => {
    try { localStorage.setItem('game.babyMinutes', JSON.stringify(minutes)); localStorage.setItem('game.babySound', JSON.stringify(sound)) } catch { /* private mode */ }
    // the whole screen, and keep it awake (both are fine to be refused)
    try { void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {}) } catch { /* no fullscreen */ }
    void keepAwake()
    setScreen('play')
  }

  // (the welcome screen goes as soon as Baby Play is on the page)
  useEffect(() => { (window as unknown as { __splashDone?: () => void }).__splashDone?.() }, [])

  // the toy runs while playing (and behind the grown-up's sum)
  useEffect(() => {
    if (screen === 'setup') return
    const canvas = canvasRef.current
    if (!canvas || toy.current) return
    const secs = Number(param('babysecs') ?? NaN)
    const scene = Number(param('babyscene') ?? NaN)
    toy.current = startBaby(canvas, { seconds: Number.isFinite(secs) ? secs : minutes * 60, sound, scene: Number.isFinite(scene) ? scene : undefined })
    window.__babyNext = () => toy.current?.next()
  }, [screen, minutes, sound])

  const stopToy = useCallback(() => {
    toy.current?.stop()
    toy.current = null
    void wake.current?.release().catch(() => {})
    wake.current = null
    try { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}) } catch { /* not fullscreen */ }
  }, [])
  useEffect(() => () => stopToy(), [stopToy])

  // while the grown-up's sum is up, the toy takes no touches or keys
  useEffect(() => { toy.current?.pause(screen === 'gate') }, [screen])

  useEffect(() => {
    window.__babyDebug = () => ({ ...(toy.current?.debug() ?? ({} as BabyDebug)), screen })
    return () => { delete window.__babyDebug }
  }, [screen])

  // the screen comes back on after the tablet was put down
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible' && toy.current) void keepAwake() }
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [keepAwake])

  // hold the lock for three seconds
  const holding = useRef(false)
  const holdStart = (e: React.SyntheticEvent) => {
    e.preventDefault()
    if (holding.current) return
    holding.current = true
    const t0 = performance.now()
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / HOLD_MS)
      setHold(k)
      if (k >= 1) {
        const a = 2 + Math.floor(Math.random() * 6), b = 2 + Math.floor(Math.random() * 6)
        const wrong = [a + b + 2, a + b - 1, a + b + 3].sort(() => Math.random() - 0.5).slice(0, 2)
        setSum({ a, b, picks: [a + b, ...wrong].sort(() => Math.random() - 0.5) })
        setHold(0)
        holding.current = false
        setScreen('gate')
        return
      }
      holdRaf.current = requestAnimationFrame(tick)
    }
    holdRaf.current = requestAnimationFrame(tick)
  }
  const holdEnd = () => { holding.current = false; cancelAnimationFrame(holdRaf.current); setHold(0) }
  // (the same with the keyboard: hold Enter or Space on the lock)
  const holdKey = (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { if (e.type === 'keydown') { if (!e.repeat) holdStart(e); else e.preventDefault() } else holdEnd() } }
  useEffect(() => () => cancelAnimationFrame(holdRaf.current), [])

  const answer = (n: number) => {
    if (n === sum.a + sum.b) { stopToy(); setScreen('setup') } else setScreen('play')
  }
  const backToGame = () => { stopToy(); window.location.hash = '#/'; window.location.reload() }

  return (
    <div id="baby-root" className={`baby-root ${screen}`}>
      <canvas ref={canvasRef} className="baby-canvas" style={{ display: screen === 'setup' ? 'none' : 'block' }} />

      {screen !== 'setup' && (
        <button className="baby-lock" aria-label="Grown-ups: hold for 3 seconds to stop" onPointerDown={holdStart} onPointerUp={holdEnd}
          onPointerLeave={holdEnd} onPointerCancel={holdEnd} onContextMenu={(e) => e.preventDefault()}
          onKeyDown={holdKey} onKeyUp={holdKey} onBlur={holdEnd}
          style={{ background: `conic-gradient(rgba(255,255,255,0.95) ${hold * 360}deg, rgba(255,255,255,0.28) 0deg)` }}>
          <span>🔒</span>
        </button>
      )}

      {screen === 'gate' && (
        <div className="baby-gate" role="dialog" aria-modal="true" aria-label="Grown-ups only">
          <div className="baby-card small">
            <h2>Grown-ups only</h2>
            <p className="baby-q">What is {sum.a} + {sum.b}?</p>
            <div className="baby-picks">
              {sum.picks.map((n, i) => <button key={n} autoFocus={i === 0} className="baby-chip big" onClick={() => answer(n)}>{n}</button>)}
            </div>
            <button className="baby-link" onClick={() => setScreen('play')}>Keep playing</button>
          </div>
        </div>
      )}

      {screen === 'setup' && (
        <div className="baby-setup">
          <div className="baby-card">
            <div className="baby-faces" aria-hidden="true"><BabyFaces /></div>
            <h1>Baby Play</h1>
            <p className="baby-sub">A gentle toy for the littlest ones. Every touch makes something nice happen: bubbles, animal friends, a rainbow to play, fish and stars.</p>
            <div className="baby-row">
              <span className="baby-label">Play for</span>
              <div className="baby-chips">
                {TIMES.map((m) => (
                  <button key={m} className={`baby-chip${minutes === m ? ' on' : ''}`} data-min={m} onClick={() => setMinutes(m)}>{m === 0 ? 'No limit' : `${m} min`}</button>
                ))}
              </div>
            </div>
            <div className="baby-row">
              <span className="baby-label">Sound</span>
              <div className="baby-chips">
                <button className={`baby-chip${sound ? ' on' : ''}`} onClick={() => setSound(true)}>🔊 On</button>
                <button className={`baby-chip${!sound ? ' on' : ''}`} onClick={() => setSound(false)}>🔇 Off</button>
              </div>
            </div>
            <button className="baby-start" data-action="baby-start" onClick={begin}>▶ Start</button>
            <ul className="baby-tips">
              <li><b>To stop:</b> hold the 🔒 in the top corner for 3 seconds, then answer a sum. (With a keyboard: Tab to the 🔒 and hold Enter.)</li>
              <li><b>When time is up</b> the sky turns to night, a lullaby plays and the toy goes quiet.</li>
              <li><b>So little hands can't leave the app:</b> turn on Guided Access (iPad, iPhone) or App pinning (Android).</li>
              <li>Nothing flashes and the sounds are soft. It goes quiet when you put the device away. Only your chosen time and sound setting are kept, on this device; nothing is sent anywhere. No ads.</li>
              <li>Babies learn most from you: play along when you can, and keep screen time short.</li>
            </ul>
            <button className="baby-link" data-action="baby-back" onClick={backToGame}>⬅ Back to Shine Like Stars</button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Three of the animal friends on the set-up card (drawn by the same code as in the toy). */
function BabyFaces() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    cv.width = 300 * dpr; cv.height = 96 * dpr
    const c = cv.getContext('2d')!
    c.scale(dpr, dpr)
    drawAnimal(c, 'bunny', 62, 58, 30)
    drawAnimal(c, 'chick', 150, 54, 32)
    drawAnimal(c, 'cow', 238, 56, 31)
  }, [])
  return <canvas ref={ref} style={{ width: 300, maxWidth: '100%', height: 'auto', aspectRatio: '300 / 96' }} />
}
