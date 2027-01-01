import { useEffect, useRef } from 'react'

// Random chat: a man or woman (the same as the user) walks down a street and asks people to talk.
// People say no until the server finds a partner. Then the next one says yes:
// man with woman exchange salam from a distance (no touching, eyes lowered, right hand on the chest),
// two of the same kind shake hands and embrace.
type G2 = 'm' | 'f'
type Props = { searching: boolean; found: boolean; me: G2; want: G2 | 'any'; peer: G2 | null; onMet: () => void }

type Look = {
  g: G2; skin: string; hair: string; top: string; pants: string
  head?: 'short' | 'long' | 'hijab' | 'cap' | 'bun'; beard?: boolean; suit?: boolean; orna?: string
}
const HERO: Record<G2, Look> = {
  m: { g: 'm', skin: '#b97b58', hair: '#16100e', top: '#1e2744', pants: '#1a2038', head: 'short', beard: true, suit: true },
  f: { g: 'f', skin: '#c98f6c', hair: '#1b120f', top: '#2f6f8f', pants: '#24384f', head: 'long', orna: '#f2c14e' },
}
const MEN: Look[] = [
  { g: 'm', skin: '#a86d4c', hair: '#14100f', top: '#3c8f73', pants: '#3f4350', head: 'short' },
  { g: 'm', skin: '#c48a66', hair: '#2b1b12', top: '#eef1f6', pants: '#d8dde8', head: 'cap', beard: true },
  { g: 'm', skin: '#b57c5a', hair: '#56545a', top: '#b9822f', pants: '#4b3d36', head: 'short', beard: true },
  { g: 'm', skin: '#cf9a74', hair: '#1a1312', top: '#4c7fd8', pants: '#2c3348', head: 'short' },
]
const WOMEN: Look[] = [
  { g: 'f', skin: '#d29872', hair: '#2a1a12', top: '#d9645a', pants: '#3b4668', head: 'long', orna: '#f4e1c1' },
  { g: 'f', skin: '#bd8361', hair: '#17100e', top: '#6d55a8', pants: '#2f2a4a', head: 'hijab', orna: '#c9b8ea' },
  { g: 'f', skin: '#c98f6b', hair: '#20130e', top: '#2f8c86', pants: '#2b4250', head: 'bun', orna: '#f0b7a4' },
  { g: 'f', skin: '#d8a27c', hair: '#181010', top: '#8d3f63', pants: '#40293a', head: 'hijab', orna: '#efc6d6' },
]
const ASK = ['আসসালামু আলাইকুম, একটু কথা বলবেন?', 'হ্যালো! কথা বলার সময় হবে?', 'কেমন আছেন? একটু গল্প করবেন?', 'নতুন বন্ধু খুঁজছি, কথা বলবেন?', 'আপনার দিনটা কেমন গেল?', 'পাঁচ মিনিট গল্প করা যাবে?']
const NO = ['দুঃখিত, এখন ব্যস্ত', 'আজ না, ভালো থাকবেন', 'একটু তাড়া আছে', 'মাফ করবেন, এখন পারছি না', 'অন্য একদিন, কেমন?', 'পরে কথা হবে']
const BYE = ['ঠিক আছে, ভালো থাকবেন', 'আচ্ছা, ধন্যবাদ', 'কোনো সমস্যা নেই', 'আপনার দিন ভালো কাটুক']
const YES = ['হ্যাঁ, অবশ্যই!', 'ওয়ালাইকুম আসসালাম, বলুন', 'চলুন, গল্প করি!', 'জি, খুব ভালো লাগবে']
const GLAD = ['আলাপ করে ভালো লাগবে!', 'ধন্যবাদ! চলুন শুরু করি', 'অনেক খুশি হলাম!']

const W = 360, H = 292, GROUND = 258, HERO_X = 122, MEET = 66
const THIGH = 34.2, SHIN = 33.8, UPPER = 24, FORE = 23, STRIDE = 36, STANCE = 0.6

type G = CanvasRenderingContext2D
type V = [number, number]
type Pose = {
  x: number; dir: 1 | -1; look: Look; t: number; phase: number; walk: number
  hug: number; bow: number; shake: number; nod: number; wave: number; talk: boolean
}

const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
const smooth = (k: number) => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x) }
const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))
  return `rgb(${c.join(',')})`
}
// Two bones from a to target; "bend" says which way the joint points
function joint(a: V, target: V, l1: number, l2: number, bend: 1 | -1): [V, V] {
  const dx = target[0] - a[0], dy = target[1] - a[1]
  const d = Math.max(Math.abs(l1 - l2) + 0.1, Math.min(l1 + l2 - 0.1, Math.hypot(dx, dy)))
  const base = Math.atan2(dy, dx)
  const off = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)) * bend
  const k: V = [a[0] + Math.cos(base + off) * l1, a[1] + Math.sin(base + off) * l1]
  return [k, [a[0] + Math.cos(base) * d, a[1] + Math.sin(base) * d]]
}
const path = (g: G, fill: string | CanvasGradient, draw: () => void) => { g.fillStyle = fill; g.beginPath(); draw(); g.fill() }
const oval = (g: G, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) =>
  path(g, fill, () => g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2))
// A rounded, tapering piece of an arm or leg
function bone(g: G, a: V, b: V, r1: number, r2: number, color: string) {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
  path(g, color, () => {
    g.arc(a[0], a[1], r1, ang + Math.PI / 2, ang - Math.PI / 2)
    g.arc(b[0], b[1], r2, ang - Math.PI / 2, ang + Math.PI / 2)
    g.closePath()
  })
}
const line = (g: G, pts: V[], w: number, color: string) => {
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke()
}

// Where a foot is during one step: on the ground moving back, then swinging forward
function foot(phase: number): V {
  const p = ((phase % 1) + 1) % 1
  if (p < STANCE) return [STRIDE / 2 - STRIDE * (p / STANCE), 0]
  const u = (p - STANCE) / (1 - STANCE)
  return [-STRIDE / 2 + STRIDE * smooth(u), -Math.sin(Math.PI * u) * 10]
}

function person(g: G, p: Pose, layer: 'back' | 'body' | 'front') {
  const { look, walk, hug, bow } = p
  const woman = look.g === 'f'
  const breathe = Math.sin(p.t * 2.2) * 0.5 * (1 - walk)
  // legs stay almost straight, so the body is carried tall
  const height = 67.6 * (1 - walk) + walk * (66.3 - Math.cos(p.phase * Math.PI * 4) * 0.9)
  const hip: V = [0, GROUND - 4 - height]
  const lean = walk * 0.8 + hug * 5 // back straight, chest out
  const sh: V = [hip[0] + lean, hip[1] - 43 + breathe]
  g.save(); g.translate(p.x, 0); g.scale(p.dir, 1)

  const leg = (offset: number, far: boolean) => {
    const [fx, fy] = foot(p.phase + offset)
    const target: V = [hip[0] * (1 - walk) + (fx * walk) + (far ? -3 : 3) * (1 - walk), GROUND - 4 + fy * walk]
    const [knee, end] = joint(hip, target, THIGH, SHIN, -1)
    const cloth = far ? shade(look.pants, -0.28) : look.pants
    bone(g, hip, knee, 7, 4.9, cloth)
    bone(g, knee, end, 4.9, 3.5, cloth)
    if (!far) line(g, [[hip[0] + 3, hip[1] + 6], [knee[0] + 2.5, knee[1]], [end[0] + 1.6, end[1] - 3]], 0.8, 'rgba(255,255,255,.2)') // pressed crease catching the sun
    const roll = fy < -1 ? 0.3 : fx > STRIDE * 0.38 ? -0.22 : 0 // toe off, heel strike
    g.save(); g.translate(end[0], end[1]); g.rotate(roll * walk)
    path(g, woman ? '#6b3f34' : '#14151a', () => { g.moveTo(-4, -2); g.quadraticCurveTo(3, -4, 10, 0); g.quadraticCurveTo(13, 4, 9, 5); g.lineTo(-4, 5); g.closePath() })
    line(g, [[1, -1.4], [7, 0.4]], 1, 'rgba(255,255,255,.55)') // polish
    line(g, [[-4, 5], [9.5, 5]], 1.2, '#050506')
    g.restore()
  }
  const arm = (offset: number, front: boolean) => {
    const s: V = [sh[0] + (front ? 1 : -2), sh[1] + 6]
    const swing = Math.sin((p.phase + offset) * Math.PI * 2) * walk
    let hand: V = [s[0] + swing * 15 + 2, s[1] + 41 - Math.abs(swing) * 5]
    if (front && p.wave) hand = mix(hand, [s[0] + 28, s[1] + 8 + Math.sin(p.t * 7) * 2.5], p.wave)
    // a little hand movement while speaking
    if (front && p.talk && !walk) hand = mix(hand, [s[0] + 17, s[1] + 24 + Math.sin(p.t * 5) * 3], 0.7 * (1 - Math.max(bow, hug)))
    // salam: the right hand rests on the chest
    if (front) hand = mix(hand, [sh[0] + 7, sh[1] + 18], bow)
    // arms around the other person
    hand = mix(hand, [s[0] + 39, s[1] + (front ? 17 : 4)], hug)
    const [elbow, end] = joint(s, hand, UPPER, FORE, 1)
    const cloth = front ? look.top : shade(look.top, -0.25)
    bone(g, s, elbow, 5.6, 4.2, cloth)
    if (front) line(g, [[s[0] + 2, s[1]], [elbow[0] + 2, elbow[1] - 2]], 1, 'rgba(255,255,255,.2)')
    bone(g, elbow, end, 4.2, 3, look.suit ? cloth : woman ? cloth : look.skin)
    if (look.suit) bone(g, mix(elbow, end, 0.82), mix(elbow, end, 0.92), 3.2, 3.2, '#f4f6fb')
    const a = Math.atan2(end[1] - elbow[1], end[0] - elbow[0])
    const palm: V = [end[0] + Math.cos(a) * 3, end[1] + Math.sin(a) * 3]
    oval(g, palm[0], palm[1], 4.6, 3, look.skin, a)
    line(g, [palm, [palm[0] + Math.cos(a - 0.9) * 4.4, palm[1] + Math.sin(a - 0.9) * 4.4]], 1.9, look.skin) // thumb
    line(g, [[palm[0] + Math.cos(a) * 1, palm[1] + Math.sin(a) * 1], [palm[0] + Math.cos(a) * 4, palm[1] + Math.sin(a) * 4]], 0.6, shade(look.skin, -0.3))
  }

  if (layer === 'back') { leg(0.5, true); arm(0, false) }
  if (layer === 'front') arm(0.5, true)
  if (layer === 'body') {
    leg(0, false)
    const cloth = g.createLinearGradient(sh[0] - 14, 0, sh[0] + 16, 0)
    cloth.addColorStop(0, shade(look.top, -0.2)); cloth.addColorStop(0.55, look.top); cloth.addColorStop(1, shade(look.top, 0.12))
    const hem = woman ? hip[1] + 27 : look.suit ? hip[1] + 9 : look.head === 'cap' ? hip[1] + 26 : hip[1] + 6
    const flare = woman ? 6 : 1
    path(g, cloth, () => {
      g.moveTo(hip[0] - 9 - flare + swingHem(p), hem)
      g.quadraticCurveTo(hip[0] - 7, hip[1] - 14, sh[0] - 10, sh[1] + 5)
      g.quadraticCurveTo(sh[0] - 6, sh[1] - 4, sh[0] + 2, sh[1] - 4)
      g.quadraticCurveTo(sh[0] + 11, sh[1] - 1, sh[0] + (woman ? 12 : 11), sh[1] + 16)
      g.quadraticCurveTo(hip[0] + 7, hip[1] - 12, hip[0] + 9 + flare + swingHem(p), hem)
      g.closePath()
    })
    if (look.suit) {
      path(g, '#f7f8fc', () => { g.moveTo(sh[0] + 3, sh[1] - 3); g.lineTo(sh[0] + 10, sh[1] + 3); g.lineTo(sh[0] + 6, sh[1] + 22); g.closePath() })
      path(g, '#aab3c6', () => { g.moveTo(sh[0] + 6, sh[1]); g.lineTo(sh[0] + 9, sh[1] + 2); g.lineTo(sh[0] + 8, sh[1] + 17); g.lineTo(sh[0] + 6, sh[1] + 21); g.closePath() })
      line(g, [[sh[0] + 2, sh[1] - 3], [sh[0] + 6, sh[1] + 23], [hip[0] + 7, hem]], 1, shade(look.top, 0.25))
      oval(g, hip[0] + 7, hip[1] - 6, 1.3, 1.3, shade(look.top, 0.4))
    }
    // head
    const hx = sh[0] + 1 + p.shake * 2.6 + bow * 1 + hug * 2
    const hy = sh[1] - 19 + bow * 2.5 + Math.abs(p.nod) * 2.5 // chin up; lowered only a little for salam
    const turn = p.shake * 2.2
    const cloth2 = look.orna ?? look.top
    if (look.head === 'hijab') path(g, cloth2, () => {
      g.moveTo(hx + 3, hy - 15); g.bezierCurveTo(hx - 19, hy - 17, hx - 13, hy + 5, sh[0] - 11, sh[1] + 15)
      g.quadraticCurveTo(sh[0] + 2, sh[1] + 20, sh[0] + 9, sh[1] + 6); g.quadraticCurveTo(hx + 14, hy + 4, hx + 3, hy - 15)
    })
    if (look.head === 'long') path(g, look.hair, () => {
      g.moveTo(hx, hy - 13); g.bezierCurveTo(hx - 17, hy - 12, hx - 9, hy + 12, hx - 15 - swingHem(p), hy + 29)
      g.quadraticCurveTo(hx - 6, hy + 32, hx - 2, hy + 24); g.lineTo(hx + 2, hy)
    })
    if (look.head === 'bun') oval(g, hx - 11, hy + 3, 7, 7, look.hair)
    bone(g, [sh[0] + 1, sh[1] - 2], [hx - 0.5, hy + 6], 4.4, 3.9, shade(look.skin, -0.1))
    const skin = g.createRadialGradient(hx + 4, hy - 3, 2, hx, hy, 15)
    skin.addColorStop(0, shade(look.skin, 0.14)); skin.addColorStop(1, shade(look.skin, -0.08))
    // side of the face: forehead, nose, lips, chin and jaw
    path(g, skin, () => {
      g.moveTo(hx - 9, hy - 2); g.bezierCurveTo(hx - 10, hy - 15, hx + 9, hy - 15, hx + 9 + turn, hy - 4)
      g.lineTo(hx + 12.5 + turn, hy + 2); g.quadraticCurveTo(hx + 13 + turn, hy + 4, hx + 9.5 + turn, hy + 4.2)
      g.quadraticCurveTo(hx + 10.5 + turn, hy + 9, hx + 7, hy + 11.5); g.quadraticCurveTo(hx + 1, hy + 13, hx - 4, hy + 7)
      g.quadraticCurveTo(hx - 9, hy + 4, hx - 9, hy - 2)
    })
    oval(g, hx - 3.6, hy + 0.5, 2.1, 3.1, shade(look.skin, -0.18))
    const closed = hug > 0.7 || bow > 0.5 || (p.t + p.x * 0.013) % 3.4 < 0.13 // lowered gaze during salam
    const ex = hx + 5 + turn
    if (closed) line(g, [[ex - 1.8, hy - 2], [ex, hy - 1], [ex + 1.8, hy - 2]], 1, '#2a1a14')
    else { oval(g, ex, hy - 2, 1.9, 1.4, '#fff'); oval(g, ex + 0.6, hy - 2, 1, 1.15, '#2a1a14') }
    line(g, [[ex - 2.6, hy - 5], [ex + 0.5, hy - 6], [ex + 2.6, hy - 5.2]], woman ? 0.9 : 1.5, look.hair)
    const open = p.talk ? Math.abs(Math.sin(p.t * 13)) * 1.8 : 0
    if (open > 0.4) oval(g, hx + 7.5 + turn, hy + 7.4, 2, open, '#6d2f2a')
    else line(g, [[hx + 5.5 + turn, hy + 7], [hx + 8 + turn, hy + 7.8], [hx + 10 + turn, hy + 6.8]], woman ? 1.5 : 1, woman ? '#b0505a' : '#8a4a40')
    if (woman) oval(g, hx + 3, hy + 3.5, 2.4, 1.5, 'rgba(225,110,110,.28)')
    if (look.beard) {
      line(g, [[hx + 5 + turn, hy + 5.8], [hx + 10.5 + turn, hy + 5.6]], 1.6, look.hair)
      path(g, look.suit ? 'rgba(22,16,14,.7)' : look.hair, () => {
        g.moveTo(hx - 3, hy + 6); g.quadraticCurveTo(hx + 2, hy + 15, hx + 9, hy + 10)
        g.quadraticCurveTo(hx + 6, hy + 10, hx + 3, hy + 9); g.quadraticCurveTo(hx, hy + 8, hx - 3, hy + 6)
      })
    }
    if (look.head === 'hijab') line(g, [[hx + 6, hy - 11], [hx - 4, hy - 10], [hx - 6, hy + 2], [hx - 1, hy + 12]], 4.2, cloth2)
    else path(g, look.hair, () => {
      g.moveTo(hx - 9.5, hy + (woman ? 6 : 1)); g.bezierCurveTo(hx - 14, hy - 12, hx - 4, hy - 18.5, hx + 5, hy - 15)
      g.bezierCurveTo(hx + 11, hy - 14, hx + 12, hy - 9, hx + 10, hy - 6)
      g.quadraticCurveTo(hx + 4, hy - 10, hx - 1, hy - 7); g.quadraticCurveTo(hx - 5, hy - 5, hx - 6, hy + 1)
    })
    if (look.head === 'cap') path(g, '#f6f7fa', () => { g.ellipse(hx - 1, hy - 10, 10.5, 7, -0.12, Math.PI, Math.PI * 2) })
    // sunlight along the side that faces the sun
    const lit = p.dir === 1 ? 'rgba(255,214,140,.6)' : 'rgba(255,240,205,.3)'
    line(g, [[sh[0] + 9, sh[1] + 4], [sh[0] + (woman ? 11 : 10), sh[1] + 17], [hip[0] + 8, hip[1] - 6]], 1.4, lit)
    if (look.head !== 'hijab') line(g, [[hx + 3, hy - 14.5], [hx + 9, hy - 11.5]], 1.3, lit)
    // scarf across the chest
    if (woman && look.head !== 'hijab') line(g, [[sh[0] - 6, sh[1] + 2], [sh[0] + 9, sh[1] + 19], [sh[0] + 1, sh[1] - 1]], 3.6, cloth2)
  }
  g.restore()
}
const swingHem = (p: Pose) => Math.sin(p.phase * Math.PI * 4) * 1.6 * p.walk

function bubble(g: G, x: number, text: string, mine: boolean, k: number) {
  g.save(); g.font = '600 12.5px Inter, "Noto Sans Bengali", sans-serif'
  const lines = ['']
  for (const word of text.split(' ')) {
    const next = (lines[lines.length - 1] + ' ' + word).trim()
    if (g.measureText(next).width > 150 && lines[lines.length - 1]) lines.push(word)
    else lines[lines.length - 1] = next
  }
  const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 24, h = lines.length * 17 + 12
  const left = Math.max(6, Math.min(W - w - 6, x - w / 2)), bottom = 86
  g.translate(x, bottom); g.scale(k, k); g.translate(-x, -bottom)
  g.shadowColor = 'rgba(30,50,110,.22)'; g.shadowBlur = 9; g.shadowOffsetY = 3
  path(g, mine ? '#2f6bdc' : '#ffffff', () => g.roundRect(left, bottom - h, w, h, mine ? [14, 14, 14, 3] : [14, 14, 3, 14]))
  g.shadowColor = 'transparent'
  g.fillStyle = mine ? '#fff' : '#17264a'; g.textAlign = 'center'; g.textBaseline = 'middle'
  lines.forEach((l, i) => g.fillText(l, left + w / 2, bottom - h + 14.5 + i * 17))
  g.restore()
}

const mod = (v: number, m: number) => ((v % m) + m) % m

// The city is painted once into pictures and then only slid along, so it stays smooth on small phones
const CITY = 720, ROAD = 360, HORIZON = GROUND - 28
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
function sheet(w: number, h: number, dpr: number, paint: (g: G) => void) {
  const c = document.createElement('canvas')
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr)
  const g = c.getContext('2d')!
  g.scale(dpr, dpr); paint(g)
  return c
}
const box = (g: G, x: number, y: number, w: number, h: number, fill: string | CanvasGradient) => { g.fillStyle = fill; g.fillRect(x, y, w, h) }

function glass(g: G, x: number, y: number, w: number, h: number, r: () => number) {
  const sky = g.createLinearGradient(x, y, x + w, y + h)
  sky.addColorStop(0, '#a9d2ff'); sky.addColorStop(0.5, '#4f7fb8'); sky.addColorStop(1, '#23436e')
  box(g, x, y, w, h, sky)
  if (r() < 0.45) path(g, 'rgba(255,244,210,.75)', () => { g.moveTo(x + w * 0.5, y); g.lineTo(x + w * 0.85, y); g.lineTo(x + w * 0.25, y + h); g.lineTo(x, y + h); g.closePath() })
}
function window_(g: G, x: number, y: number, w: number, h: number, frame: string, r: () => number) {
  box(g, x - 1.5, y - 1.5, w + 3, h + 3, frame)
  glass(g, x, y, w, h, r)
  line(g, [[x + w / 2, y], [x + w / 2, y + h]], 0.8, frame)
  box(g, x - 2.5, y + h + 1.5, w + 5, 2, '#d9d2c4')          // sill
  box(g, x - 1.5, y + h + 3.5, w + 3, 1.5, 'rgba(0,0,0,.18)') // its shadow
}
function building(g: G, x: number, w: number, h: number, kind: number, r: () => number) {
  const top = HORIZON - h
  const base = ['#a8503a', '#b9ac94', '#d9d3c7', '#5d82ad', '#99452f'][kind]
  box(g, x, top, w, h, base)
  if (kind === 0 || kind === 4) { // brick by brick
    for (let y = top, row = 0; y < HORIZON; y += 4, row++)
      for (let bx = x - (row % 2) * 4.5; bx < x + w; bx += 9) {
        const a = Math.max(x, bx), b = Math.min(x + w, bx + 8.2)
        if (b > a) box(g, a, y, b - a, 3.2, shade(base, r() * 0.34 - 0.18))
      }
  } else if (kind === 1) { // cut stone blocks
    for (let y = top, row = 0; y < HORIZON; y += 9, row++)
      for (let bx = x - (row % 2) * 8; bx < x + w; bx += 16) {
        const a = Math.max(x, bx), b = Math.min(x + w, bx + 15)
        if (b <= a) continue
        box(g, a, y, b - a, 8, shade(base, r() * 0.3 - 0.14))
        box(g, a, y, b - a, 1.2, 'rgba(255,255,255,.35)')
        box(g, a, y + 6.8, b - a, 1.2, 'rgba(60,45,30,.28)')
      }
  } else { // plaster and concrete
    for (let i = 0; i < w * h / 14; i++) box(g, x + r() * (w - 1), top + r() * (h - 1), 1, 1, r() < 0.5 ? 'rgba(255,255,255,.22)' : 'rgba(40,40,50,.14)')
  }
  if (kind === 3) { // glass tower
    for (let y = top + 5; y < HORIZON - 34; y += 14) for (let wx = x + 4; wx + 12 <= x + w - 2; wx += 13) glass(g, wx, y, 12, 12.5, r)
  } else {
    const cols = Math.floor((w - 8) / 17), gap = (w - cols * 10) / (cols + 1)
    for (let y = top + 12; y < HORIZON - 44; y += 21) {
      for (let i = 0; i < cols; i++) window_(g, x + gap + i * (10 + gap), y, 10, 12, kind === 2 ? '#6d6a66' : '#efe9dc', r)
      if (kind === 2) { box(g, x, y + 16, w, 2.5, '#b7b0a3'); box(g, x, y + 18.5, w, 1.5, 'rgba(0,0,0,.15)') }
    }
  }
  // roof line
  box(g, x - 2, top - 4, w + 4, 5, '#cfc7b6'); box(g, x - 2, top + 1, w + 4, 2, 'rgba(0,0,0,.22)')
  box(g, x - 2, top - 4, w + 4, 1.2, '#fff3d4')
  // ground floor: shop with glass front and cloth awning
  const sy = HORIZON - 30
  box(g, x + 2, sy, w - 4, 30, '#4a3a30')
  glass(g, x + 5, sy + 9, w - 24, 19, r); box(g, x + w - 17, sy + 8, 12, 22, '#6b4b32'); box(g, x + w - 8, sy + 19, 1.6, 3, '#e8c46a')
  const aw = ['#c9463d', '#2f7d5f', '#2d5fae', '#c98a2b'][Math.floor(r() * 4)]
  for (let i = 0, ax = x + 1; ax < x + w - 1; ax += 7, i++) {
    const a = Math.min(7, x + w - 1 - ax), fill = i % 2 ? '#f4efe4' : aw
    box(g, ax, sy, a, 7, fill); oval(g, ax + a / 2, sy + 7, a / 2, 2.4, fill)
  }
  box(g, x + 1, sy + 9.5, w - 2, 2, 'rgba(0,0,0,.18)')
  // warm sunlight on the right side, shade on the left
  const sun = g.createLinearGradient(x, 0, x + w, 0)
  sun.addColorStop(0, 'rgba(20,28,60,.28)'); sun.addColorStop(0.45, 'rgba(20,28,60,0)'); sun.addColorStop(1, 'rgba(255,198,110,.28)')
  box(g, x, top, w, h, sun)
  box(g, x + w - 1.5, top, 1.5, h, 'rgba(255,232,180,.75)')
}

function paintCity(g: G) {
  const r = seeded(77)
  let x = 0, i = 0
  while (x < CITY) {
    const w = Math.min(CITY - x, 54 + Math.floor(r() * 28))
    if (w < 40) break
    building(g, x + 1, w - 3, 96 + Math.floor(r() * 62), [0, 1, 3, 2, 4, 1, 0, 3][i++ % 8], r)
    x += w
  }
}
function paintSkyline(g: G) {
  const r = seeded(19)
  for (let x = 0; x < CITY; x += 45) {
    const h = 90 + r() * 100
    box(g, x + 2, HORIZON - h, 38, h, r() < 0.5 ? '#a9bfdf' : '#b9cbe6')
    for (let y = HORIZON - h + 7; y < HORIZON - 20; y += 10) for (let wx = x + 7; wx < x + 36; wx += 9) box(g, wx, y, 4, 5, r() < 0.2 ? '#fff0c4' : '#d6e4f7')
  }
}
// Pavement, kerb and a bitumen road with stone chips
function paintRoad(g: G) {
  const r = seeded(5), top = HORIZON
  box(g, 0, top, ROAD, 13, '#b8b0a4')
  for (let x = 0; x < ROAD; x += 18) { line(g, [[x + 5, top], [x, top + 13]], 0.8, '#8f877b'); box(g, x + 2, top + 1, 14, 1, 'rgba(255,255,255,.35)') }
  for (let x = 0; x < ROAD; x += 24) { box(g, x, top + 13, 12, 5, '#f0c53c'); box(g, x + 12, top + 13, 12, 5, '#2a2b30') }
  box(g, 0, top + 13, ROAD, 1.2, 'rgba(255,255,255,.55)')
  const y0 = top + 18
  const tar = g.createLinearGradient(0, y0, 0, H)
  tar.addColorStop(0, '#4b4d54'); tar.addColorStop(1, '#2c2d32')
  box(g, 0, y0, ROAD, H - y0, tar)
  for (let i = 0; i < 2600; i++) {
    const y = y0 + r() * (H - y0 - 1), size = 0.5 + r() * 1.2 * ((y - y0) / (H - y0) + 0.3)
    box(g, r() * (ROAD - 2), y, size, size * 0.8, ['#787a82', '#1d1e22', '#5f6068', '#9a968c', '#232428'][i % 5])
  }
  for (let x = 0; x < ROAD; x += 72) box(g, x + 10, H - 10, 38, 3.2, 'rgba(244,240,222,.85)')
}

type Art = { sky: HTMLCanvasElement; city: HTMLCanvasElement; road: HTMLCanvasElement }
function slide(g: G, img: HTMLCanvasElement, width: number, offset: number) {
  for (let x = -mod(offset, width); x < W; x += width) g.drawImage(img, x, 0, width + 0.5, H)
}
function street(g: G, art: Art, far: number, t: number) {
  const sky = g.createLinearGradient(0, 0, 0, HORIZON)
  sky.addColorStop(0, '#6fb0f2'); sky.addColorStop(0.6, '#c4e0fb'); sky.addColorStop(1, '#ffe9cf')
  g.fillStyle = sky; g.fillRect(0, 0, W, H)
  // sun with its glow
  const glow = g.createRadialGradient(312, 34, 4, 312, 34, 120)
  glow.addColorStop(0, 'rgba(255,246,205,.95)'); glow.addColorStop(0.25, 'rgba(255,220,140,.45)'); glow.addColorStop(1, 'rgba(255,220,140,0)')
  g.fillStyle = glow; g.fillRect(150, 0, W - 150, 170)
  oval(g, 312, 34, 15, 15, '#fff7d6')
  for (let i = 0; i < 3; i++) {
    const x = mod(i * 150 + 60 - t * 3 - far * 0.04, 460) - 50, y = 24 + i * 17
    for (const [dx, dy, r] of [[0, 0, 9], [11, -5, 11], [23, 0, 8]]) oval(g, x + dx, y + dy, r, r * 0.7, 'rgba(255,255,255,.88)')
  }
  for (let i = 0; i < 4; i++) { // birds
    const x = mod(t * 14 + i * 17 + (i % 2) * 40, 520) - 60, y = 46 + (i % 3) * 9, f = Math.sin(t * 7 + i) * 3
    line(g, [[x - 5, y - f], [x, y], [x + 5, y - f]], 1, '#3a4a6b')
  }
  slide(g, art.sky, CITY, far * 0.1)
  slide(g, art.city, CITY, far * 0.34)
  // glints where the sun bounces off window glass
  for (let i = 0; i < 5; i++) {
    const k = Math.max(0, Math.sin(t * 1.7 + i * 2.3))
    if (k < 0.5) continue
    const x = mod(i * 163 + 40 - far * 0.34, 520) - 60, y = 128 + ((i * 47) % 70), s = (k - 0.5) * 16
    line(g, [[x - s, y], [x + s, y]], 1, 'rgba(255,255,255,.95)'); line(g, [[x, y - s], [x, y + s]], 1, 'rgba(255,255,255,.95)')
    oval(g, x, y, s * 0.3, s * 0.3, 'rgba(255,250,220,.9)')
  }
  slide(g, art.road, ROAD, far)
  for (let i = 0; i < 3; i++) { // trees and lamp posts at the edge of the pavement
    const x = mod(i * 190 - far * 0.7, 570) - 80, y = HORIZON + 10
    bone(g, [x, y], [x + 1, y - 48], 3.8, 2.2, '#6e4c34')
    for (const [dx, dy, r] of [[0, -62, 17], [-13, -52, 12], [13, -53, 13], [3, -74, 11]]) oval(g, x + dx, y + dy, r, r * 0.92, '#3f8a52')
    for (let j = 0; j < 26; j++) oval(g, x + Math.cos(j * 2.4) * (j % 13 + 6), y - 61 + Math.sin(j * 1.7) * (j % 11 + 4), 2.6, 1.6, j % 2 ? '#8cc96a' : '#2f6f43', j)
    line(g, [[x + 90, y], [x + 90, y - 96], [x + 101, y - 96]], 2.4, '#3d4458'); line(g, [[x + 91, y - 4], [x + 91, y - 94]], 0.8, 'rgba(255,225,160,.8)')
    oval(g, x + 102, y - 94, 4.2, 3, '#ffe9b0')
  }
  // the sun shining back from the road
  g.save(); g.translate(262, H - 14); g.scale(1, 0.16)
  const shine = g.createRadialGradient(0, 0, 4, 0, 0, 120)
  shine.addColorStop(0, 'rgba(255,214,140,.34)'); shine.addColorStop(1, 'rgba(255,214,140,0)')
  oval(g, 0, 0, 120, 120, shine as unknown as string)
  g.restore()
}
// Long soft shadow falling away from the sun
function groundShadow(g: G, x: number, k = 1) {
  oval(g, x - 16 * k, GROUND + 4 * k, 34 * k, 4.6 * k, 'rgba(8,10,18,.32)')
  oval(g, x, GROUND + 2 * k, 14 * k, 3.4 * k, 'rgba(8,10,18,.35)')
}

export default function WalkScene(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef(props)
  live.current = props

  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    c.width = W * dpr; c.height = H * dpr
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const art: Art = { sky: sheet(CITY, H, dpr, paintSkyline), city: sheet(CITY, H, dpr, paintCity), road: sheet(ROAD, H, dpr, paintRoad) }

    type Step = 'idle' | 'walk' | 'ask' | 'no' | 'bye' | 'yes' | 'meet'
    let step: Step = 'idle', t = 0, clock = 0, far = 0, phase = 0, walk = 0, n = 0, told = false
    let npcX = W + 40, oldX = -200
    let npc = WOMEN[0], old = MEN[0]
    const to = (s: Step) => { step = s; t = 0 }
    const pick = (): Look => {
      const L = live.current
      const g2: G2 = L.found && L.peer ? L.peer : L.want !== 'any' ? L.want : n % 2 ? 'm' : 'f'
      const list = g2 === 'm' ? MEN : WOMEN
      return list[(Math.floor(n / (L.want === 'any' ? 2 : 1))) % list.length]
    }
    const draw = (people: Pose[]) => {
      for (const layer of ['back', 'body', 'front'] as const) people.forEach((p) => person(g, p, layer))
    }
    const still = (x: number, dir: 1 | -1, look: Look): Pose =>
      ({ x, dir, look, t: clock, phase: 0, walk: 0, hug: 0, bow: 0, shake: 0, nod: 0, wave: 0, talk: false })

    let raf = 0, last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; clock += dt
      const L = live.current
      if (!L.searching && !L.found) { if (step !== 'idle') { to('idle'); oldX = -200 } }
      else if (step === 'idle') { npc = pick(); npcX = W + 30; told = false; to('walk') }

      walk += ((step === 'walk' ? 1 : 0) - walk) * Math.min(1, dt * 7)
      // the ground moves exactly as fast as the foot that stands on it, so feet do not slide
      const cycle = L.found ? 0.8 : 1.05
      if (walk > 0.02) {
        phase += dt / cycle
        const d = dt * (STRIDE / (STANCE * cycle)) * walk
        far += d; oldX -= d
        if (step === 'walk') {
          npcX -= d
          if (npcX <= HERO_X + MEET) { npcX = HERO_X + MEET; to('ask') }
        }
      }
      if (step === 'ask' && t > 1.7) to(L.found && (!L.peer || npc.g === L.peer) ? 'yes' : 'no')
      if (step === 'no' && t > 1.5) to('bye')
      if (step === 'bye' && t > 1) { old = npc; oldX = npcX; n++; npc = pick(); npcX = W + 40; to('walk') }
      if (step === 'yes' && t > 1.3) to('meet')
      if (step === 'meet' && t > 3.4 && !told) { told = true; L.onMet() }

      const same = npc.g === L.me
      const k = step === 'meet' ? smooth(t / 0.9) : 0
      const hug = same ? k : 0, bow = same ? 0 : k
      // man and woman keep a respectful distance; two of the same kind step close
      const me: Pose = {
        ...still(HERO_X + hug * 19 - bow * 12, 1, HERO[L.me]), phase, walk, hug, bow,
        wave: step === 'ask' ? smooth(t * 3) * (1 - smooth((t - 1.3) * 3)) : step === 'idle' ? 0.6 : 0,
        nod: step === 'bye' ? Math.sin(t * 6) : 0,
        talk: (step === 'ask' && t < 1.2) || step === 'bye' || (step === 'meet' && (same ? t > 1 : t > 0.5 && t < 1.8)),
      }
      const them: Pose = {
        ...still(npcX - hug * 19 + bow * 12, -1, npc), hug, bow,
        shake: step === 'no' ? Math.sin(t * 9) * (1 - smooth(t - 0.6)) : 0,
        nod: step === 'yes' ? Math.sin(t * 8) : 0,
        talk: ((step === 'no' || step === 'yes') && t < 1) || (step === 'meet' && !same && t > 1.9),
      }
      if (step === 'idle') me.x = W / 2

      street(g, art, far, clock)
      // passers-by on the pavement
      for (let i = 0; i < 4; i++) {
        const dir = i % 2 ? 1 : -1
        const x = mod(i * 118 + dir * clock * 17 - far * 0.7, 470) - 55
        g.save(); g.translate(x, HORIZON + 11); g.scale(0.6, 0.6); g.translate(-x, -GROUND)
        const look = (i % 2 ? MEN : WOMEN)[(i + 1) % 4]
        groundShadow(g, x)
        draw([{ ...still(x, dir as 1 | -1, look), phase: clock / 1.1 + i * 0.3, walk: 1, talk: i === 2 }])
        g.restore()
      }
      const near = step === 'idle' ? [me] : [them, me]
      for (const p of near) groundShadow(g, p.x)
      if (oldX > -60 && step !== 'idle') groundShadow(g, oldX)
      // the one who said no stays behind while our walker goes on
      if (oldX > -60 && step !== 'idle') draw([still(oldX, -1, old)])
      draw(near)

      const pop = smooth(t * 5)
      if (step === 'ask') bubble(g, HERO_X, ASK[n % ASK.length], true, pop)
      if (step === 'no') bubble(g, npcX, NO[n % NO.length], false, pop)
      if (step === 'bye') bubble(g, HERO_X, BYE[n % BYE.length], true, pop)
      if (step === 'yes') bubble(g, npcX, YES[n % YES.length], false, pop)
      if (step === 'meet') {
        if (same) {
          if (t > 0.9) {
            bubble(g, (me.x + them.x) / 2, GLAD[n % GLAD.length], true, smooth((t - 0.9) * 5))
            for (let i = 0; i < 7; i++) {
              const f = (t * 0.5 + i / 7) % 1
              g.globalAlpha = 1 - f; g.fillStyle = i % 2 ? '#3f7be0' : '#ef5b7b'
              g.font = `${11 + (i % 3) * 4}px sans-serif`; g.textAlign = 'center'
              g.fillText('\u2665', (me.x + them.x) / 2 + Math.sin(i * 2.4 + f * 4) * 52, 200 - f * 100)
            }
            g.globalAlpha = 1
          }
        } else if (t > 0.4 && t < 1.9) bubble(g, me.x, 'আসসালামু আলাইকুম', true, smooth((t - 0.4) * 5))
        else if (t >= 1.9) bubble(g, them.x, 'ওয়ালাইকুমুস সালাম', false, smooth((t - 1.9) * 5))
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  // People who turned motion off should not wait for the walking to finish
  useEffect(() => {
    if (!props.found || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setTimeout(() => live.current.onMet(), 600)
    return () => window.clearTimeout(t)
  }, [props.found])

  return <canvas ref={ref} role="img" aria-label="A person walking down a street, asking people to talk" className="mx-auto block w-full max-w-sm overflow-hidden rounded-3xl shadow-soft" />
}
