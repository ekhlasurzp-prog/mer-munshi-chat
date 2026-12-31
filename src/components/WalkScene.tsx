import { useEffect, useRef } from 'react'

// Random chat: an illustrated young man walks up to people and asks to talk. People say no
// until the server finds a partner; then the next person says yes and they hug.
type Props = { searching: boolean; found: boolean; onMet: () => void }

type Look = { skin: string; hair: string; top: string; pants: string; long?: boolean; hero?: boolean }
const HERO: Look = { skin: '#b97b58', hair: '#17120f', top: '#1d2540', pants: '#171d33', hero: true }
const PEOPLE: Look[] = [
  { skin: '#d59a73', hair: '#2a1a12', top: '#e2725b', pants: '#3d4a6b', long: true },
  { skin: '#a96f4e', hair: '#111111', top: '#3f9d7c', pants: '#4b4b55' },
  { skin: '#c98d66', hair: '#3b2417', top: '#8a63c9', pants: '#2f3550', long: true },
  { skin: '#bd8462', hair: '#5d5d66', top: '#d9a23b', pants: '#54433a' },
  { skin: '#cf956f', hair: '#1b1210', top: '#4a82de', pants: '#333a4d' },
]
const NO = ['না, ধন্যবাদ', 'এখন ব্যস্ত', 'পরে কথা হবে', 'দুঃখিত, না']
const W = 360, H = 250, GROUND = 228, HERO_X = 118, MEET = 74

type G = CanvasRenderingContext2D
type Pose = { x: number; dir: 1 | -1; look: Look; phase: number; walk: number; hug: number; shake: number; wave: number }

const limb = (g: G, pts: number[][], w: number, color: string) => {
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke()
}
const oval = (g: G, x: number, y: number, rx: number, ry: number, color: string) => {
  g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill()
}
const shape = (g: G, color: string, draw: () => void) => { g.fillStyle = color; g.beginPath(); draw(); g.fill() }
// Angle 0 points down, positive angles point forward
const end = (x: number, y: number, len: number, a: number): number[] => [x + Math.sin(a) * len, y + Math.cos(a) * len]

function person(g: G, p: Pose, layer: 'back' | 'body' | 'front') {
  const { look, phase, walk, hug } = p
  const bob = walk * Math.abs(Math.cos(phase)) * 2.5
  const lean = hug * 5
  const hipY = GROUND - 66 - bob
  const sh = [lean, hipY - 42]
  g.save(); g.translate(p.x, 0); g.scale(p.dir, 1)

  const leg = (offset: number, shade: boolean) => {
    const a = Math.sin(phase + offset) * 0.48 * walk
    const bend = Math.max(0, Math.cos(phase + offset)) * 0.85 * walk
    const knee = end(0, hipY, 32, a)
    const foot = end(knee[0], knee[1], 31, a - bend)
    limb(g, [[0, hipY], knee, foot], 11, shade ? '#0f1424' : look.pants)
    limb(g, [[foot[0] - 1, foot[1] + 1], [foot[0] + 9, foot[1] + 1]], 7, '#111114')
  }
  const arm = (offset: number, front: boolean) => {
    let a = -Math.sin(phase + offset) * 0.5 * walk + 0.05
    let fore = a + 0.25 + walk * 0.15
    a += (1.35 - a) * hug; fore += ((front ? 2.0 : 1.75) - fore) * hug
    if (front && p.wave) { a += (0.9 - a) * p.wave; fore += (2.5 - fore) * p.wave }
    const from = [sh[0] + (front ? 1 : -2), sh[1] + 7]
    const elbow = end(from[0], from[1], 22, a)
    const hand = end(elbow[0], elbow[1], 21, fore)
    limb(g, [from, elbow, hand], 9, look.top)
    if (look.hero) limb(g, [end(elbow[0], elbow[1], 17, fore), end(elbow[0], elbow[1], 19, fore)], 8, '#f3f5fa')
    oval(g, hand[0], hand[1], 4.2, 4.2, look.skin)
  }

  if (layer === 'back') { leg(Math.PI, true); arm(Math.PI, false) }
  if (layer === 'front') arm(0, true)
  if (layer === 'body') {
    leg(0, false)
    // Jacket or shirt
    shape(g, look.top, () => {
      g.moveTo(-10, hipY + 5); g.quadraticCurveTo(-14, sh[1] + 16, sh[0] - 9, sh[1] + 1)
      g.quadraticCurveTo(sh[0], sh[1] - 6, sh[0] + 9, sh[1] + 1); g.quadraticCurveTo(15, sh[1] + 18, 10, hipY + 5)
    })
    if (look.hero) {
      shape(g, '#f7f8fc', () => { g.moveTo(sh[0] + 1, sh[1] - 3); g.lineTo(sh[0] + 11, sh[1] + 3); g.lineTo(7, sh[1] + 27) })
      shape(g, '#aab2c2', () => {
        g.moveTo(sh[0] + 5, sh[1] - 1); g.lineTo(sh[0] + 9, sh[1] + 2); g.lineTo(10, sh[1] + 20); g.lineTo(7, sh[1] + 25); g.lineTo(6, sh[1] + 18)
      })
    }
    // Neck and head (seen from slightly to the side)
    const hx = sh[0] + 2 + hug * 3 + p.shake * 2.5, hy = sh[1] - 19
    limb(g, [[sh[0] + 1, sh[1] - 1], [hx, hy + 8]], 8, look.skin)
    if (look.long) shape(g, look.hair, () => {
      g.moveTo(hx - 2, hy - 15); g.bezierCurveTo(hx - 21, hy - 12, hx - 14, hy + 14, hx - 16, hy + 22)
      g.lineTo(hx - 2, hy + 17); g.lineTo(hx, hy)
    })
    shape(g, look.skin, () => {
      g.moveTo(hx - 11, hy - 4); g.bezierCurveTo(hx - 11, hy - 18, hx + 13, hy - 18, hx + 13, hy - 3)
      g.bezierCurveTo(hx + 13, hy + 9, hx + 8, hy + 16, hx + 3, hy + 16); g.bezierCurveTo(hx - 5, hy + 15, hx - 11, hy + 7, hx - 11, hy - 4)
    })
    const turn = p.shake * 2.5
    // nose, ear
    shape(g, look.skin, () => { g.moveTo(hx + 12 + turn, hy - 2); g.lineTo(hx + 16 + turn, hy + 4); g.lineTo(hx + 11 + turn, hy + 5) })
    oval(g, hx - 6, hy + 1, 2.6, 3.8, '#9c6244')
    // eyes and brows
    for (const ex of [2.2, 9.2]) {
      if (hug > 0.7) limb(g, [[hx + ex - 2 + turn, hy - 1], [hx + ex + turn, hy + 0.5], [hx + ex + 2 + turn, hy - 1]], 1.3, '#241712')
      else { oval(g, hx + ex + turn, hy - 1, 1.9, 1.5, '#fff'); oval(g, hx + ex + turn + 0.5, hy - 1, 1.2, 1.3, '#241712') }
      limb(g, [[hx + ex - 2.6 + turn, hy - 4.6], [hx + ex + 2.4 + turn, hy - 5.2]], look.hero ? 2 : 1.4, look.hair)
    }
    if (look.hero) {
      // mustache and chin beard
      limb(g, [[hx + 3, hy + 8.6], [hx + 8, hy + 6.8], [hx + 12.5, hy + 8.2]], 1.9, look.hair)
      limb(g, [[hx + 4, hy + 14], [hx + 9, hy + 13.4]], 2.8, 'rgba(23,18,15,.85)')
    }
    limb(g, [[hx + 5 + turn, hy + 10], [hx + 8 + turn, hy + (p.hug > 0.3 ? 11.4 : 10.6)], [hx + 11 + turn, hy + 9.6]], 1.4, '#7b3b32')
    // hair on top
    shape(g, look.hair, () => {
      g.moveTo(hx - 11, hy + 3)
      g.bezierCurveTo(hx - 17, hy - 14, hx - 6, hy - 23, hx + 5, hy - 20)
      g.bezierCurveTo(hx + 14, hy - 20, hx + 17, hy - 12, hx + 13, hy - 6)
      g.quadraticCurveTo(hx + 7, hy - 12, hx + 1, hy - 8)
      g.quadraticCurveTo(hx - 5, hy - 7, hx - 7, hy + 2)
    })
  }
  g.restore()
}

function bubble(g: G, x: number, y: number, text: string, mine: boolean, k: number) {
  g.save(); g.font = '600 13px Inter, "Noto Sans Bengali", sans-serif'
  const w = g.measureText(text).width + 22
  const left = Math.max(6, Math.min(W - w - 6, x - w / 2))
  g.translate(x, y + 16); g.scale(k, k); g.translate(-x, -y - 16)
  g.shadowColor = 'rgba(48,92,180,.22)'; g.shadowBlur = 8; g.shadowOffsetY = 3
  shape(g, mine ? '#2f6bdc' : '#ffffff', () => g.roundRect(left, y - 14, w, 28, mine ? [14, 14, 14, 3] : [14, 14, 3, 14]))
  g.shadowColor = 'transparent'
  g.fillStyle = mine ? '#fff' : '#17264a'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText(text, left + w / 2, y + 1)
  g.restore()
}

function scenery(g: G, far: number) {
  g.clearRect(0, 0, W, H)
  const mod = (v: number, m: number) => ((v % m) + m) % m
  for (let i = 0; i < 7; i++) {
    const x = mod(i * 78 - far * 0.35, 546) - 80, h = 58 + ((i * 37) % 52)
    g.fillStyle = 'rgba(143,176,238,.20)'; g.beginPath(); g.roundRect(x, GROUND - h - 14, 48, h + 14, [10, 10, 0, 0]); g.fill()
  }
  // people passing in the distance
  for (let i = 0; i < 5; i++) {
    const x = mod(i * 97 - far * 0.65, 485) - 60, y = GROUND - 16
    oval(g, x, y - 46, 6, 6.5, 'rgba(74,130,222,.28)')
    limb(g, [[x, y - 34], [x, y - 20]], 11, 'rgba(74,130,222,.28)')
    const s = Math.sin(far / 16 + i * 2) * 6
    limb(g, [[x + s, y], [x, y - 18], [x - s, y]], 4.5, 'rgba(74,130,222,.28)')
  }
  g.fillStyle = '#dce7fb'; g.fillRect(0, GROUND + 2, W, H - GROUND)
  for (let x = -mod(far, 46); x < W; x += 46) limb(g, [[x, GROUND + 13], [x + 18, GROUND + 13]], 2.5, '#c3d4f6')
}

export default function WalkScene({ searching, found, onMet }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef({ searching, found, onMet })
  live.current = { searching, found, onMet }

  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    c.width = W * dpr; c.height = H * dpr
    g.setTransform(dpr, 0, 0, dpr, 0, 0)

    type Step = 'idle' | 'walk' | 'ask' | 'no' | 'yes' | 'hug'
    let step: Step = 'idle', t = 0, far = 0, phase = 0, walk = 0, n = 0, told = false
    let npcX = W + 40, oldX = -100, old = PEOPLE[0]
    const to = (s: Step) => { step = s; t = 0 }

    let raf = 0, last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt
      const L = live.current
      if (!L.searching && !L.found) { if (step !== 'idle') { to('idle'); npcX = W + 40 } }
      else if (step === 'idle') { npcX = W + 30; told = false; to('walk') }

      const moving = step === 'walk'
      walk += ((moving ? 1 : 0) - walk) * Math.min(1, dt * 9)
      if (moving) {
        phase += dt * 6.4
        const d = dt * 92
        far += d; oldX -= d; npcX -= d
        if (npcX <= HERO_X + MEET) { npcX = HERO_X + MEET; to('ask') }
      }
      if (step === 'ask' && t > 1.1) to(L.found ? 'yes' : 'no')
      if (step === 'no' && t > 1.3) { old = PEOPLE[n % PEOPLE.length]; oldX = npcX; n++; npcX = W + 60; to('walk') }
      if (step === 'yes' && t > 0.9) to('hug')
      if (step === 'hug' && t > 2.3 && !told) { told = true; L.onMet() }

      const hug = step === 'hug' ? Math.min(1, t / 0.7) : 0
      const ease = hug * hug * (3 - 2 * hug)
      const look = PEOPLE[n % PEOPLE.length]
      const me: Pose = {
        x: HERO_X + ease * 22, dir: 1, look: HERO, phase, walk, hug: ease, shake: 0,
        wave: step === 'ask' ? Math.min(1, t * 4) * 0.8 : step === 'idle' ? 0.55 + Math.sin(now / 260) * 0.12 : 0,
      }
      const them: Pose = {
        x: npcX - ease * 22, dir: -1, look, phase: 0, walk: 0, hug: ease,
        shake: step === 'no' ? Math.sin(t * 13) : 0, wave: 0,
      }
      if (step === 'idle') me.x = W / 2

      scenery(g, far)
      for (const x of [me.x, ...(step === 'idle' ? [] : [them.x])]) oval(g, x, GROUND + 4, 24, 5, 'rgba(30,60,130,.14)')
      // The person who said no stays behind while he walks on
      if (oldX > -60 && step !== 'idle') (['back', 'body', 'front'] as const).forEach((l) =>
        person(g, { x: oldX, dir: -1, look: old, phase: 0, walk: 0, hug: 0, shake: 0, wave: 0 }, l))
      const pair = step === 'idle' ? [me] : [them, me]
      for (const layer of ['back', 'body', 'front'] as const) pair.forEach((p) => person(g, p, layer))

      if (step === 'ask') bubble(g, HERO_X + 6, 48, 'কথা বলবেন?', true, Math.min(1, t * 6))
      if (step === 'no') bubble(g, npcX, 48, NO[n % NO.length], false, Math.min(1, t * 6))
      if (step === 'yes') bubble(g, npcX, 48, 'হ্যাঁ, চলুন!', false, Math.min(1, t * 6))
      if (step === 'hug' && t > 0.5) for (let i = 0; i < 6; i++) {
        const k = (t * 0.55 + i / 6) % 1
        const x = (me.x + them.x) / 2 + Math.sin(i * 2.4 + k * 4) * 30, y = 90 - k * 76
        g.globalAlpha = 1 - k; g.fillStyle = i % 2 ? '#3f7be0' : '#ef5b7b'
        g.font = `${12 + (i % 3) * 4}px sans-serif`; g.textAlign = 'center'; g.fillText('\u2665', x, y); g.globalAlpha = 1
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  // People who turned motion off should not wait for the walking to finish
  useEffect(() => {
    if (!found || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setTimeout(() => live.current.onMet(), 600)
    return () => window.clearTimeout(t)
  }, [found])

  return <canvas ref={ref} role="img" aria-label="A man walking up to people to find someone to talk with" className="mx-auto block w-full max-w-sm" />
}
